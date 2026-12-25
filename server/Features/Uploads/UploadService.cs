using System.Security.Cryptography;
using System.Text.Json;
using StlaTdm.Api.Features.Catalog;
using StlaTdm.Api.Features.Experiments;
using StlaTdm.Api.Features.Identity;
using StlaTdm.Api.Features.Sync;
using StlaTdm.Api.Features.Team;
using StlaTdm.Api.Features.Workspace;
using StlaTdm.Api.Storage.SharedFolder;

namespace StlaTdm.Api.Features.Uploads;

public sealed class UploadException(string code, string message, string? field = null) : Exception(message)
{
    public string Code { get; } = code;
    public string? Field { get; } = field;
}

public sealed record ExpectedEntry(string Path, string Kind, long Size);

public sealed record UploadItemView(
    string ItemId, string Kind, string RootName, long ByteSize, int EntryCount, string? Comment, string UploadedBy, string UploadedByName,
    DateTimeOffset UploadedAt, bool Withdrawn, string? WithdrawnByName, DateTimeOffset? WithdrawnAt, string State, string? ErrorCode,
    bool WithdrawalPending = false, string ParentId = "", string? FolderId = null, string? RecordId = null);

// A published original of a record, as Project files lists it: the same upload item plus the record it belongs to.
public sealed record RecordOriginal(UploadItemView Item, string RecordId, string Vin, string TestName, string TestDate);

public static class UploadPaths
{
    public const int MaxDepth = 32;
    public const int MaxPathLength = 200;

    // Splits a relative path the browser reports into validated segments. Rejects traversal and anything Windows would refuse.
    public static string[]? Segments(string? raw)
    {
        if (string.IsNullOrEmpty(raw)) return [];
        if (raw.Length > MaxPathLength || raw.StartsWith('/') || raw.Contains('\\') || raw.Contains(':')) return null;
        var parts = raw.Split('/');
        return parts.Length <= MaxDepth && parts.All(WindowsNameRules.IsValidSegment) ? parts : null;
    }
}

// Streams original files straight into a staging folder on the shared drive (no local copy), records a
// manifest with sizes and SHA-256 values, verifies it by reading back, and queues the publish.
public sealed class UploadService(
    CatalogService catalog, ExperimentService experiments, UploadStore store, OutboxStore outbox, SyncEngine engine,
    WorkspaceStore workspace, TeamService team, TimeProvider time, ILogger<UploadService> logger)
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    private string Shared() =>
        workspace.Get()?.SharedPath ?? throw new SharedFolderException(ErrorCodes.SharedDisconnected, "No shared folder is configured.");

    public static string StagingRoot(string shared, string projectId, string itemId) =>
        Path.Combine(CommitLog.ProjectDirectory(shared, projectId), "staging", itemId);

    public async Task<UploadStart> BeginAsync(Account account, string projectId, string parentKind, string parentId, string name, string kind, string? comment, string? clientItemId, List<SourceEntry>? source)
    {
        if (kind is not ("file" or "directory")) throw new UploadException(ErrorCodes.FieldInvalid, "Unknown upload kind.", "kind");
        if (!WindowsNameRules.IsValidSegment(name)) throw new UploadException(ErrorCodes.NameInvalid, "That name cannot be used as a Windows file name.", "name");
        if (comment?.Length > 2000) throw new UploadException(ErrorCodes.FieldInvalid, "The comment is too long.", "comment");

        UploadSource.Validate(kind, source);
        var itemId = Guid.TryParse(clientItemId, out var parsed) ? parsed.ToString("N") : Guid.NewGuid().ToString("N");
        if (store.Get(itemId) is { } existing)
        {
            if (existing.AccountId != account.Id) throw new UploadException(ErrorCodes.NotFound, "Unknown upload.");
            return UploadSource.Resume(existing, projectId, parentKind, parentId, name, kind, source, store);
        }

        if (parentKind is not (UploadParents.Experiment or UploadParents.Folder)) throw new UploadException(ErrorCodes.FieldInvalid, "Unknown upload target.", "parentKind");
        var experiment = parentKind == UploadParents.Experiment ? await experiments.GetAsync(account, projectId, parentId) : null;
        if (experiment is { Version: 0 }) throw new UploadException(ErrorCodes.VersionConflict, "This test is still waiting to sync.");

        var shared = Shared();
        await catalog.RequireOpenProjectAsync(shared, projectId);
        var replayer = catalog.Project(shared, projectId);
        await replayer.RefreshAsync();
        var parent = replayer.Read(s => experiment is null ? s.RequireOpenFolder(parentId) : s.Categories.GetValueOrDefault(experiment.CategoryId));
        if (parent is null && experiment?.CategoryId is not "") throw new UploadException(ErrorCodes.NotFound, "That resource folder does not exist.");
        if (parent?.Archived == true) throw new UploadException(ErrorCodes.Archived, experiment is null ? "The resource folder is archived." : "The category is archived.");
        if (replayer.Read(s => s.Uploads.Values.Any(u => (parentKind == UploadParents.Folder ? TestDataFolder.Location(projectId, u) == parentId : u.ParentKind == parentKind && u.ParentId == parentId) && !u.Withdrawn && string.Equals(u.RootName, name, StringComparison.OrdinalIgnoreCase))))
        {
            throw new UploadException(ErrorCodes.NameConflict, "An upload with that name already exists here. Rename it or withdraw the existing one.", "name");
        }

        await SharedIo.RunAsync(() => Directory.CreateDirectory(Path.Combine(StagingRoot(shared, projectId, itemId), "data")));
        store.Create(new UploadSession(itemId, account.Id, projectId, parentKind, parentId, name, kind, string.IsNullOrWhiteSpace(comment) ? null : comment.Trim(), UploadStates.Staging, null, time.GetUtcNow()), source);
        return new(itemId, []);
    }

    public async Task<StagedEntry> PutFileAsync(Account account, string itemId, string? relPath, Stream body, CancellationToken cancellationToken)
    {
        var session = RequireSession(account, itemId);
        var (target, rel) = Resolve(session, relPath, isDirectory: false);
        await SharedIo.RunAsync(() => Directory.CreateDirectory(Path.GetDirectoryName(target)!));

        long size = 0;
        using var hash = IncrementalHash.CreateHash(HashAlgorithmName.SHA256);
        try
        {
            await using var file = new FileStream(target, FileMode.Create, FileAccess.Write, FileShare.None, 1 << 16, useAsync: true);
            var buffer = new byte[1 << 16];
            int read;
            while ((read = await body.ReadAsync(buffer, cancellationToken)) > 0)
            {
                await file.WriteAsync(buffer.AsMemory(0, read), cancellationToken);
                hash.AppendData(buffer, 0, read);
                size += read;
            }
            await file.FlushAsync(cancellationToken);
        }
        catch
        {
            TryDelete(target);
            throw;
        }

        var entry = new StagedEntry(rel, "file", size, Convert.ToHexString(hash.GetHashAndReset()));
        store.UpsertEntry(itemId, entry);
        store.SetState(itemId, UploadStates.Staging);
        return entry;
    }

    public async Task<StagedEntry> AddDirectoryAsync(Account account, string itemId, string? relPath)
    {
        var session = RequireSession(account, itemId);
        var (target, rel) = Resolve(session, relPath, isDirectory: true);
        await SharedIo.RunAsync(() => Directory.CreateDirectory(target));
        var entry = new StagedEntry(rel, "directory", 0, null);
        store.UpsertEntry(itemId, entry);
        return entry;
    }

    // Checks the staged folder against what the browser says it sent, reads every file back from the share to
    // verify its size and SHA-256, writes the manifest, and queues the publish.
    public async Task<UploadItemView> CompleteAsync(Account account, TeamStatus me, string itemId, List<ExpectedEntry> expected)
    {
        var session = RequireSession(account, itemId, allowPublished: true);
        var shared = Shared();
        var recorded = store.Entries(itemId);

        var want = expected.Select(e => (Path: e.Path ?? "", e.Kind, e.Size)).ToHashSet();
        var have = recorded.Select(e => (Path: e.RelPath, Kind: e.EntryKind, e.Size)).ToHashSet();
        var source = store.Source(itemId);
        if (source is not null && !want.SetEquals(source.Select(e => (e.Path, e.Kind, e.Size))))
            throw new UploadException(ErrorCodes.UploadSourceChanged, "The completion list differs from the original selection.");
        if (!want.SetEquals(have))
        {
            if (session.State is UploadStates.Staging or UploadStates.Failed) store.SetState(itemId, UploadStates.Failed, ErrorCodes.UploadIncomplete);
            var missing = want.Except(have).Select(e => e.Path).Take(5);
            throw new UploadException(ErrorCodes.UploadIncomplete, "Some items are missing or have a different size: " + string.Join(", ", missing));
        }
        if (session.Kind == "file" && (recorded.Count != 1 || recorded[0].RelPath != "")) throw new UploadException(ErrorCodes.UploadIncomplete, "A file upload must contain exactly one file.");

        // The first response may have been lost after publication; staging may already have been promoted.
        if (session.State is UploadStates.Ready or UploadStates.Published)
        {
            try
            {
                if (await ViewAsync(account, session.ProjectId, itemId) is { State: UploadStates.Published } published) return published;
            }
            catch (Exception e) when (session.State != UploadStates.Published && e is CommitLockBusyException or SharedFolderException)
            {
                // A busy/unreachable ledger must still allow the original staged item to queue for publication.
            }
        }

        var root = Path.Combine(StagingRoot(shared, session.ProjectId, itemId), "data", session.RootName);
        await SharedIo.RunAsync(() =>
        {
            foreach (var entry in recorded.Where(e => e.EntryKind == "file"))
            {
                var path = entry.RelPath == "" ? root : Path.Combine(root, entry.RelPath.Replace('/', Path.DirectorySeparatorChar));
                using var stream = File.OpenRead(path);
                var actual = Convert.ToHexString(SHA256.HashData(stream));
                if (stream.Length != entry.Size || actual != entry.Sha256)
                {
                    throw new UploadException(ErrorCodes.UploadIncomplete, $"The staged copy of '{entry.RelPath}' does not match what was sent.");
                }
            }
        });

        var manifest = new Manifest(itemId, session.Kind, session.RootName, time.GetUtcNow(),
            recorded.Select(e => new ManifestEntry(e.RelPath, e.EntryKind, e.Size, e.Sha256)).ToList());
        var manifestJson = JsonSerializer.Serialize(manifest, Json);
        var digest = ChangeStore.Digest(manifestJson);
        await SharedIo.RunAsync(() => File.WriteAllText(Path.Combine(StagingRoot(shared, session.ProjectId, itemId), "manifest.json"), manifestJson));

        var payload = new PublishUpload(itemId, session.ParentKind, session.ParentId, session.Kind, session.RootName,
            recorded.Where(e => e.EntryKind == "file").Sum(e => e.Size), recorded.Count, digest, session.Comment, me.MemberId!);
        var json = ChangeStore.Serialize(payload);
        store.QueuePublish(new OutboxOperation(itemId, account.Id, me.MemberId, session.ProjectId, UploadActions.Publish, itemId, 0, json,
            OutboxStatus.Pending, 0, null, null, time.GetUtcNow()));
        try
        {
            await engine.RunAsync();
        }
        catch (Exception e) when (e is not OperationCanceledException)
        {
            // Stays queued; the item shows as waiting to publish.
            logger.LogWarning(e, "Immediate publish for upload {ItemId} failed at stage upload-publish; item remains queued.", itemId);
        }
        var saved = outbox.Find(itemId) ?? throw new UploadException(ErrorCodes.UploadIncomplete, "Missing publish operation.");
        if (saved.Status == OutboxStatus.Conflict)
        {
            store.SetState(itemId, UploadStates.Failed, saved.LastErrorCode);
            throw new UploadException(saved.LastErrorCode ?? ErrorCodes.NameConflict, "The upload could not be published.");
        }
        try
        {
            return await ViewAsync(account, session.ProjectId, itemId) ?? PendingView(session, recorded);
        }
        catch (Exception e) when (e is CommitLockBusyException or SharedFolderException)
        {
            // Published or not, the item is saved and queued; the list shows its real state once the drive answers.
            return PendingView(session, recorded);
        }
    }

    private static UploadItemView PendingView(UploadSession s, List<StagedEntry> entries) => new(
        s.ItemId, s.Kind, s.RootName, entries.Where(e => e.EntryKind == "file").Sum(e => e.Size), entries.Count, s.Comment, "", "", s.CreatedAt,
        false, null, null, UploadStates.Ready, null, ParentId: s.ParentId);

    public async Task<List<UploadItemView>> ListAsync(Account account, string projectId, string parentKind, string parentId)
    {
        var shared = Shared();
        await catalog.RequireProjectAsync(shared, projectId);
        var names = (await team.ListMembersAsync()).Members.ToDictionary(m => m.MemberId, m => m.DisplayName);
        var replayer = catalog.Project(shared, projectId);
        await replayer.RefreshAsync();
        var published = replayer.Read(s =>
        {
            if (parentKind == UploadParents.Experiment && s.ActiveRecord(parentId) is null)
                throw new UploadException(ErrorCodes.NotFound, "The record does not exist.");
            return s.Uploads.Values.Where(u => s.HasActiveParent(u) && (parentKind == UploadParents.Folder
                ? TestDataFolder.Location(projectId, u) == parentId
                : u.ParentKind == parentKind && u.ParentId == parentId)).OrderBy(u => u.UploadedAt).ToList();
        });
        var waiting = outbox.List(account.Id, OutboxStatus.Pending, OutboxStatus.Blocked)
            .Where(o => o.Scope == projectId && o.Action == UploadActions.Withdraw).Select(o => o.TargetId).ToHashSet();
        var views = published.Select(u => View(u, names) with { WithdrawalPending = !u.Withdrawn && waiting.Contains(u.ItemId) }).ToList();
        var publishedIds = published.Select(p => p.ItemId).ToHashSet();
        views.AddRange(store.ForParent(account.Id, projectId, parentKind, parentId)
            .Where(s => !publishedIds.Contains(s.ItemId))
            .Select(s => new UploadItemView(s.ItemId, s.Kind, s.RootName, store.Entries(s.ItemId).Sum(e => e.Size), store.Entries(s.ItemId).Count,
                s.Comment, "", "", s.CreatedAt, false, null, null, s.State, s.ErrorCode, ParentId: s.ParentId)));
        return views;
    }

    // Every published, not withdrawn item in the resource folders of a vehicle model.
    public async Task<List<UploadItemView>> ListLibraryAsync(string projectId)
    {
        var shared = Shared();
        await catalog.RequireProjectAsync(shared, projectId);
        var names = (await team.ListMembersAsync()).Members.ToDictionary(m => m.MemberId, m => m.DisplayName);
        var replayer = catalog.Project(shared, projectId);
        await replayer.RefreshAsync();
        return replayer.Read(s => s.Uploads.Values.Where(u => u.FolderId is not null && !u.Withdrawn && s.HasActiveParent(u)).OrderBy(u => u.UploadedAt).Select(u => View(u, names)).ToList());
    }

    // Every published, not withdrawn original of a record (or of one record), with the record it belongs to. The items are
    // the same ones the record lists; this is only the Project files view of them.
    public async Task<List<RecordOriginal>> ListRecordOriginalsAsync(string projectId, string? recordId)
    {
        var shared = Shared();
        await catalog.RequireProjectAsync(shared, projectId);
        var names = (await team.ListMembersAsync()).Members.ToDictionary(m => m.MemberId, m => m.DisplayName);
        var replayer = catalog.Project(shared, projectId);
        await replayer.RefreshAsync();
        return replayer.Read(s =>
        {
            if (recordId is not null && s.ActiveRecord(recordId) is null) throw new UploadException(ErrorCodes.NotFound, "The record does not exist.");
            return s.Uploads.Values
                .Where(u => u.ParentKind == UploadParents.Experiment && !u.Withdrawn && (recordId is null || u.ParentId == recordId) && s.HasActiveParent(u))
                .OrderBy(u => u.UploadedAt)
                .Select(u =>
                {
                    var e = s.Experiments[u.ParentId];
                    return new RecordOriginal(View(u, names), e.Id, e.Vin, e.Name, e.TestDate);
                }).ToList();
        });
    }

    private async Task<UploadItemView?> ViewAsync(Account account, string projectId, string itemId)
    {
        var session = store.Get(itemId);
        var list = await ListAsync(account, projectId, session?.ParentKind ?? "", session?.ParentId ?? "");
        return list.FirstOrDefault(v => v.ItemId == itemId);
    }

    private static UploadItemView View(UploadItem u, Dictionary<string, string> names) => new(
        u.ItemId, u.Kind, u.RootName, u.ByteSize, u.EntryCount, u.Comment, u.UploadedBy, names.GetValueOrDefault(u.UploadedBy, u.UploadedBy),
        u.UploadedAt, u.Withdrawn, u.WithdrawnBy is null ? null : names.GetValueOrDefault(u.WithdrawnBy, u.WithdrawnBy), u.WithdrawnAt,
        UploadStates.Published, null, ParentId: u.ParentId, FolderId: u.FolderId, RecordId: u.ParentKind == UploadParents.Experiment ? u.ParentId : null);

    private UploadSession RequireSession(Account account, string itemId, bool allowPublished = false)
    {
        var session = store.Get(itemId);
        if (session is null || session.AccountId != account.Id) throw new UploadException(ErrorCodes.NotFound, "Unknown upload.");
        if (!allowPublished && session.State is UploadStates.Published or UploadStates.Ready) throw new UploadException(ErrorCodes.NameConflict, "This upload was already published.");
        return session;
    }

    private (string Target, string Rel) Resolve(UploadSession session, string? relPath, bool isDirectory)
    {
        var shared = Shared();
        var root = Path.Combine(StagingRoot(shared, session.ProjectId, session.ItemId), "data", session.RootName);
        if (session.Kind == "file")
        {
            if (isDirectory) throw new UploadException(ErrorCodes.PathInvalid, "A file upload has no folders.", "path");
            return (root, "");
        }
        var segments = UploadPaths.Segments(relPath);
        if (segments is null || segments.Length == 0 && !isDirectory) throw new UploadException(ErrorCodes.PathInvalid, "That path cannot be used.", "path");
        return (Path.Combine([root, .. segments]), string.Join('/', segments));
    }

    private static void TryDelete(string path)
    {
        try
        {
            File.Delete(path);
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
        }
    }
}
