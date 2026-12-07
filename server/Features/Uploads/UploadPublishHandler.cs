using System.Text.Json;
using StlaTdm.Api.Features.Catalog;
using StlaTdm.Api.Features.Experiments;
using StlaTdm.Api.Features.Sync;
using StlaTdm.Api.Features.Team;
using StlaTdm.Api.Storage;
using StlaTdm.Api.Storage.SharedFolder;

namespace StlaTdm.Api.Features.Uploads;

// What one unfinished publish needs, whether the person's own computer or another one finishes it.
public sealed record PendingPublish(string OpId, string Scope, string TargetId, string MemberId, string DeviceId, string LocalAccountId, string Payload);

// Written to the shared drive before the folder moves, so another computer can finish the publish if this one stops.
// Paths are relative to the shared folder because every computer may reach it under a different drive letter or UNC name.
public sealed record PublishIntent(
    string OpId, string Scope, string ItemId, string MemberId, string DeviceId, string LocalAccountId, string Action, string TargetId, string Payload,
    string StagingPath, string FinalPath, string ManifestDigest);

// Moves a verified staged upload to its permanent place and publishes the receipt. Every step can be repeated:
// the manifest and intent files are written once, the move is skipped if it already happened, and the receipt
// is idempotent by operation ID, so an interrupted publish is simply retried (or taken over by another computer).
public sealed class UploadPublishHandler(CatalogService catalog, RosterStore rosters, UploadStore uploads, StorageContext storage) : IOperationHandler
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public string Action => UploadActions.Publish;

    public static string ExperimentDirectory(string shared, Node project, ProjectScopeState state, Experiment experiment)
    {
        var chain = new List<string>();
        for (var id = experiment.CategoryId.Length == 0 ? null : experiment.CategoryId; id is not null;)
        {
            var category = state.Categories[id];
            chain.Insert(0, category.DirectoryName);
            id = category.ParentId;
        }
        return Path.Combine([shared, project.DirectoryName, "tests", .. chain, experiment.DirectoryName]);
    }

    // Where the items of a test or of a resource folder live. Throws if the test or folder is gone or archived.
    public static string ParentDirectory(string shared, Node project, ProjectScopeState state, PublishUpload p)
    {
        if (p.ParentKind == UploadParents.Folder)
        {
            var folder = state.RequireOpenFolder(p.ParentId);
            return Path.Combine(shared, project.DirectoryName, "resources", folder.DirectoryName);
        }
        var e = state.ActiveRecord(p.ParentId) ?? throw new CommitConflictException(ErrorCodes.NotFound, "The test does not exist.");
        if (e.CategoryId.Length > 0 && state.Categories[e.CategoryId].Archived) throw new CommitConflictException(ErrorCodes.Archived, "The category is archived.");
        return ExperimentDirectory(shared, project, state, e);
    }

    public static string IntentPath(string control, string opId) => Path.Combine(control, "intents", opId + ".json");

    public async Task<PublishOutcome> PublishAsync(OutboxOperation operation, string sharedPath, CancellationToken cancellationToken) =>
        new PublishOutcome.Published(await FinishAsync(
            new PendingPublish(operation.OpId, operation.Scope, operation.TargetId, operation.MemberId ?? "", storage.DeviceId, operation.AccountId, operation.Payload),
            sharedPath, takenOverBy: null));

    // Runs (or repeats) the whole publish for `pending.MemberId`. A computer taking over passes its own member as `takenOverBy`;
    // the receipt then keeps the original member as the actor.
    public async Task<CommitRecord> FinishAsync(PendingPublish pending, string sharedPath, string? takenOverBy)
    {
        var p = JsonSerializer.Deserialize<PublishUpload>(pending.Payload, Json)!;
        var project = await catalog.RequireOpenProjectAsync(sharedPath, pending.Scope);
        var replayer = catalog.Project(sharedPath, pending.Scope);
        await replayer.RefreshAsync();
        var roster = await SharedIo.RunAsync(() => rosters.ReadRoster(sharedPath))
            ?? throw new CommitConflictException(ErrorCodes.TeamNotFound, "There is no team on this shared folder.");
        var memberId = pending.MemberId;
        // The publish was started by one member on one computer; both must still be approved, wherever it is finished.
        var approved = roster.Members.Any(m => m.MemberId == memberId && m.Enabled)
            && roster.Devices.Any(d => d.DeviceId == pending.DeviceId && d.LocalAccountId == pending.LocalAccountId && d.MemberId == memberId && d.ApprovalState == DeviceStates.Approved);
        if (!approved)
        {
            throw new CommitConflictException(ErrorCodes.DeviceNotApproved, "The member or the computer that started this upload is no longer approved.");
        }

        var finalDirectory = replayer.Read(s =>
        {
            var parent = ParentDirectory(sharedPath, project, s, p);
            if (NameTaken(s, p, pending.Scope)) throw new CommitConflictException(ErrorCodes.NameConflict, "An upload with that name already exists here.");
            return Path.Combine(parent, "upload-" + p.ItemId);
        });

        var control = CommitLog.ProjectDirectory(sharedPath, pending.Scope);
        var staging = UploadService.StagingRoot(sharedPath, pending.Scope, p.ItemId);
        await SharedIo.RunAsync(() => Promote(p, pending, sharedPath, control, staging, finalDirectory));

        var digest = await SharedIo.RunAsync(() => replayer.Changes.Write(pending.OpId, pending.Payload));
        var result = await replayer.AppendAsync(
            pending.OpId, UploadActions.Publish, pending.TargetId, digest, memberId,
            receipts =>
            {
                catalog.RequireOpenProjectAsync(sharedPath, pending.Scope).GetAwaiter().GetResult();
                replayer.CatchUp(receipts);
                replayer.Read(s =>
                {
                    ParentDirectory(sharedPath, project, s, p);
                    if (NameTaken(s, p, pending.Scope)) throw new CommitConflictException(ErrorCodes.NameConflict, "An upload with that name already exists here.");
                    return true;
                });
            },
            takenOverBy: takenOverBy);

        uploads.SetState(p.ItemId, UploadStates.Published);
        await SharedIo.RunAsync(() => Close(control, pending.OpId, staging));
        return result.Record;
    }

    private static bool NameTaken(ProjectScopeState s, PublishUpload p, string projectId) =>
        s.Uploads.Values.Any(u => (p.ParentKind == UploadParents.Folder ? TestDataFolder.Location(projectId, u) == p.ParentId : u.ParentKind == p.ParentKind && u.ParentId == p.ParentId) && !u.Withdrawn && u.ItemId != p.ItemId && string.Equals(u.RootName, p.RootName, StringComparison.OrdinalIgnoreCase));

    // Public so a test can stop a publish right after the move, as a crashed computer would.
    public static void Promote(PublishUpload p, PendingPublish pending, string shared, string control, string staging, string finalDirectory)
    {
        var data = Path.Combine(staging, "data");
        var manifestPath = Path.Combine(control, "manifests", p.ItemId + ".json");
        if (!Directory.Exists(finalDirectory))
        {
            if (!Directory.Exists(data))
            {
                throw new CommitConflictException(ErrorCodes.StagingMissing, "The staged files are no longer on the shared drive.");
            }
            var manifestJson = File.ReadAllText(Path.Combine(staging, "manifest.json"));
            if (ChangeStore.Digest(manifestJson) != p.ManifestDigest)
            {
                throw new CommitConflictException(ErrorCodes.UploadIncomplete, "The staged manifest does not match the upload.");
            }
            Directory.CreateDirectory(Path.GetDirectoryName(manifestPath)!);
            WriteOnce(manifestPath, manifestJson);
            var intent = new PublishIntent(
                pending.OpId, pending.Scope, p.ItemId, pending.MemberId, pending.DeviceId, pending.LocalAccountId, UploadActions.Publish, pending.TargetId, pending.Payload,
                Path.GetRelativePath(shared, data), Path.GetRelativePath(shared, finalDirectory), p.ManifestDigest);
            Directory.CreateDirectory(Path.Combine(control, "intents"));
            WriteOnce(IntentPath(control, pending.OpId), JsonSerializer.Serialize(intent, Json));
            Directory.CreateDirectory(Path.GetDirectoryName(finalDirectory)!);
            Directory.Move(data, finalDirectory);
        }
        else if (!File.Exists(manifestPath))
        {
            var staged = Path.Combine(staging, "manifest.json");
            if (File.Exists(staged))
            {
                Directory.CreateDirectory(Path.GetDirectoryName(manifestPath)!);
                WriteOnce(manifestPath, File.ReadAllText(staged));
            }
        }
    }

    // The receipt exists, so the intent is done and the staging folder (only the manifest copy is left in it) is not needed.
    internal static void Close(string control, string opId, string staging)
    {
        TryDeleteFile(IntentPath(control, opId));
        TryDeleteFile(Path.Combine(control, "intents", opId + ".attention.json"));
        TryDeleteDirectory(staging);
    }

    private static void WriteOnce(string path, string content)
    {
        if (File.Exists(path)) return;
        var temp = path + "." + Guid.NewGuid().ToString("N") + ".tmp";
        File.WriteAllText(temp, content);
        try
        {
            File.Move(temp, path, overwrite: false);
        }
        catch (IOException) when (File.Exists(path))
        {
            File.Delete(temp);
        }
    }

    private static void TryDeleteFile(string path)
    {
        try
        {
            File.Delete(path);
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
        }
    }

    internal static void TryDeleteDirectory(string directory)
    {
        try
        {
            if (Directory.Exists(directory)) Directory.Delete(directory, recursive: true);
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
        }
    }
}
