using System.Text.Json;
using StlaTdm.Api.Features.Catalog;
using StlaTdm.Api.Features.Experiments;
using StlaTdm.Api.Features.Sync;
using StlaTdm.Api.Features.Team;
using StlaTdm.Api.Storage.SharedFolder;

namespace StlaTdm.Api.Features.Uploads;

// Moves a verified staged upload to its permanent place and publishes the receipt. Every step can be repeated:
// the manifest and intent files are written once, the move is skipped if it already happened, and the receipt
// is idempotent by operation ID, so an interrupted publish is simply retried (or taken over by another computer).
public sealed class UploadPublishHandler(CatalogService catalog, RosterStore rosters, UploadStore uploads) : IOperationHandler
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public string Action => UploadActions.Publish;

    public static string ExperimentDirectory(string shared, Node project, ProjectScopeState state, Experiment experiment)
    {
        var chain = new List<string>();
        for (var id = experiment.CategoryId; id is not null;)
        {
            var category = state.Categories[id];
            chain.Insert(0, category.DirectoryName);
            id = category.ParentId;
        }
        return Path.Combine([shared, project.DirectoryName, "tests", .. chain, experiment.DirectoryName]);
    }

    public async Task<PublishOutcome> PublishAsync(OutboxOperation operation, string sharedPath, CancellationToken cancellationToken)
    {
        var p = JsonSerializer.Deserialize<PublishUpload>(operation.Payload, Json)!;
        var project = await catalog.RequireOpenProjectAsync(sharedPath, operation.Scope);
        var replayer = catalog.Project(sharedPath, operation.Scope);
        await replayer.RefreshAsync();
        var roster = await SharedIo.RunAsync(() => rosters.ReadRoster(sharedPath))
            ?? throw new CommitConflictException(ErrorCodes.TeamNotFound, "There is no team on this shared folder.");
        var memberId = operation.MemberId ?? "";
        if (!roster.Members.Any(m => m.MemberId == memberId && m.Enabled))
        {
            throw new CommitConflictException(ErrorCodes.DeviceNotApproved, "The member is no longer enabled.");
        }

        var (experiment, finalDirectory) = replayer.Read(s =>
        {
            var e = s.Experiments.GetValueOrDefault(p.ExperimentId) ?? throw new CommitConflictException(ErrorCodes.NotFound, "The test does not exist.");
            if (s.Categories[e.CategoryId].Archived) throw new CommitConflictException(ErrorCodes.Archived, "The category is archived.");
            if (s.Uploads.Values.Any(u => u.ExperimentId == e.Id && !u.Withdrawn && u.ItemId != p.ItemId && string.Equals(u.RootName, p.RootName, StringComparison.OrdinalIgnoreCase)))
            {
                throw new CommitConflictException(ErrorCodes.NameConflict, "An upload with that name already exists on this test.");
            }
            return (e, Path.Combine(ExperimentDirectory(sharedPath, project, s, e), "upload-" + p.ItemId));
        });

        var control = CommitLog.ProjectDirectory(sharedPath, operation.Scope);
        var staging = UploadService.StagingRoot(sharedPath, operation.Scope, p.ItemId);
        await SharedIo.RunAsync(() => Promote(p, operation, control, staging, finalDirectory));

        var digest = await SharedIo.RunAsync(() => replayer.Changes.Write(operation.OpId, operation.Payload));
        var result = await replayer.Log.AppendAsync(
            operation.OpId, operation.Action, operation.TargetId, digest, memberId,
            receipts =>
            {
                replayer.CatchUp(receipts);
                replayer.Read(s =>
                {
                    if (!s.Experiments.ContainsKey(experiment.Id)) throw new CommitConflictException(ErrorCodes.NotFound, "The test does not exist.");
                    if (s.Uploads.Values.Any(u => u.ExperimentId == experiment.Id && !u.Withdrawn && u.ItemId != p.ItemId && string.Equals(u.RootName, p.RootName, StringComparison.OrdinalIgnoreCase)))
                    {
                        throw new CommitConflictException(ErrorCodes.NameConflict, "An upload with that name already exists on this test.");
                    }
                    return true;
                });
            });

        uploads.SetState(p.ItemId, UploadStates.Published);
        await SharedIo.RunAsync(() => TryDeleteDirectory(staging));
        return new PublishOutcome.Published(result.Record);
    }

    private static void Promote(PublishUpload p, OutboxOperation operation, string control, string staging, string finalDirectory)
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
            var intent = JsonSerializer.Serialize(new { operation.OpId, p.ItemId, staging = data, final = finalDirectory, p.ManifestDigest }, Json);
            Directory.CreateDirectory(Path.Combine(control, "intents"));
            WriteOnce(Path.Combine(control, "intents", operation.OpId + ".json"), intent);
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

    private static void TryDeleteDirectory(string directory)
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
