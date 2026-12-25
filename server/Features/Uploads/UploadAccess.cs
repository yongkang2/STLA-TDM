using System.Collections.Concurrent;
using System.IO.Compression;
using System.Security.Cryptography;
using System.Text.Json;
using StlaTdm.Api.Features.Catalog;
using StlaTdm.Api.Features.Identity;
using StlaTdm.Api.Features.Search;
using StlaTdm.Api.Features.Sync;
using StlaTdm.Api.Features.Team;
using StlaTdm.Api.Features.Workspace;
using StlaTdm.Api.Storage.SharedFolder;

namespace StlaTdm.Api.Features.Uploads;

public abstract record DownloadPlan;

public sealed record FilePlan(string Path, string FileName, long Length) : DownloadPlan;

public sealed record ConsistencyIssue(string ItemId, string Path, string Code);

public sealed record ResourceHit(UploadItemView Item, string FolderId, string FolderName, List<string> Matches);

public sealed record ZipPlan(string Root, string FileName, Manifest Manifest) : DownloadPlan;

// Reads what was published (the item's file list, its originals) and withdraws items. Every read checks the
// latest published state first, so an item withdrawn on another computer is refused here too.
public sealed class UploadAccess(
    CatalogService catalog, UploadService uploads, OutboxStore outbox, SyncEngine engine, WorkspaceStore workspace, TimeProvider time,
    ILogger<UploadAccess> logger)
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    private string Shared() =>
        workspace.Get()?.SharedPath ?? throw new SharedFolderException(ErrorCodes.SharedDisconnected, "No shared folder is configured.");

    private sealed record Located(string ItemDirectory, string RootName, string Kind, string ManifestDigest, string ParentKind, string ParentId, string UploadedBy, bool Withdrawn);

    private async Task<(Located Item, string Shared)> LocateAsync(string projectId, string itemId)
    {
        var shared = Shared();
        var project = await catalog.RequireProjectAsync(shared, projectId);
        var replayer = catalog.Project(shared, projectId);
        await replayer.RefreshAsync();
        var located = replayer.Read(s =>
        {
            var item = s.Uploads.GetValueOrDefault(itemId) ?? throw new UploadException(ErrorCodes.NotFound, "That upload does not exist.");
            if (!s.HasActiveParent(item)) throw new UploadException(ErrorCodes.NotFound, "That upload does not exist.");
            var parent = item.ParentKind == UploadParents.Folder
                ? Path.Combine(shared, project.DirectoryName, "resources", s.Folders[item.StorageParentId ?? item.ParentId].DirectoryName)
                : UploadPublishHandler.ExperimentDirectory(shared, project, s, s.Experiments[item.ParentId]);
            return new Located(Path.Combine(parent, "upload-" + itemId), item.RootName, item.Kind, item.ManifestDigest, item.ParentKind, item.ParentId, item.UploadedBy, item.Withdrawn);
        });
        return (located, shared);
    }

    public async Task<List<ManifestEntry>> EntriesAsync(string projectId, string itemId)
    {
        var (item, shared) = await LocateAsync(projectId, itemId);
        if (item.Withdrawn) throw new UploadException(ErrorCodes.Withdrawn, "This upload was withdrawn.");
        return (await ReadManifestAsync(shared, projectId, itemId, item.ManifestDigest)).Entries;
    }

    public async Task<DownloadPlan> PlanAsync(string projectId, string itemId, string? path)
    {
        var (item, shared) = await LocateAsync(projectId, itemId);
        if (item.Withdrawn) throw new UploadException(ErrorCodes.Withdrawn, "This upload was withdrawn.");
        var manifest = await ReadManifestAsync(shared, projectId, itemId, item.ManifestDigest);
        var root = Path.Combine(item.ItemDirectory, item.RootName);

        if (item.Kind == "file")
        {
            if (!string.IsNullOrEmpty(path)) throw new UploadException(ErrorCodes.PathInvalid, "A file upload has no inner paths.", "path");
            return new FilePlan(root, item.RootName, manifest.Entries[0].Size);
        }
        if (string.IsNullOrEmpty(path)) return new ZipPlan(root, item.RootName + ".zip", manifest);

        // Only paths the manifest lists can be served, which also rules out traversal.
        var entry = manifest.Entries.FirstOrDefault(e => e.EntryKind == "file" && e.Path == path)
            ?? throw new UploadException(ErrorCodes.NotFound, "That file is not part of this upload.", "path");
        return new FilePlan(Path.Combine([root, .. entry.Path.Split('/')]), entry.Path.Split('/')[^1], entry.Size);
    }

    public Task<FileStream> OpenAsync(FilePlan plan) =>
        SharedIo.RunAsync(() =>
        {
            if (!File.Exists(plan.Path)) throw new UploadException(ErrorCodes.NotFound, "The file is missing on the shared drive.");
            return new FileStream(plan.Path, FileMode.Open, FileAccess.Read, FileShare.Read, 1 << 16, FileOptions.Asynchronous | FileOptions.SequentialScan);
        });

    public async Task WriteZipAsync(ZipPlan plan, Stream output, CancellationToken cancellationToken)
    {
        await using var archive = await ZipArchive.CreateAsync(output, ZipArchiveMode.Create, leaveOpen: true, entryNameEncoding: null, cancellationToken);
        await AddFolderAsync(archive, plan, "", cancellationToken);
    }

    public async Task<(List<DownloadPlan> Plans, List<string> Unavailable)> PlanBatchAsync(string projectId, string[] ids)
    {
        var plans = new List<DownloadPlan>();
        var unavailable = new List<string>();
        foreach (var id in ids)
        {
            try
            {
                var plan = await PlanAsync(projectId, id, null);
                var present = await SharedIo.RunAsync(() => plan switch
                {
                    FilePlan file => File.Exists(file.Path),
                    ZipPlan folder => Directory.Exists(folder.Root) && folder.Manifest.Entries.All(entry =>
                    {
                        var path = Path.Combine([folder.Root, .. entry.Path.Split('/')]);
                        return entry.EntryKind == "directory" ? Directory.Exists(path) : File.Exists(path);
                    }),
                    _ => false,
                });
                if (present) plans.Add(plan);
                else unavailable.Add(id);
            }
            catch (UploadException)
            {
                unavailable.Add(id);
            }
        }
        return (plans, unavailable);
    }

    public async Task WriteBatchAsync(IReadOnlyList<DownloadPlan> plans, Stream output, CancellationToken cancellationToken)
    {
        await using var archive = await ZipArchive.CreateAsync(output, ZipArchiveMode.Create, leaveOpen: true, entryNameEncoding: null, cancellationToken);
        for (var i = 0; i < plans.Count; i++)
        {
            var prefix = $"{i + 1:D2}/";
            if (plans[i] is FilePlan file)
                await AddFileAsync(archive, file, prefix + file.FileName, cancellationToken);
            else if (plans[i] is ZipPlan folder)
                await AddFolderAsync(archive, folder, prefix, cancellationToken);
        }
    }

    private async Task AddFolderAsync(ZipArchive archive, ZipPlan plan, string prefix, CancellationToken cancellationToken)
    {
        var rootName = prefix + plan.Manifest.RootName;
        if (plan.Manifest.Entries.Count == 0) archive.CreateEntry(rootName + "/");
        foreach (var entry in plan.Manifest.Entries)
        {
            var name = rootName + "/" + entry.Path;
            if (entry.EntryKind == "directory")
            {
                archive.CreateEntry(name + "/");
                continue;
            }
            var source = Path.Combine([plan.Root, .. entry.Path.Split('/')]);
            await AddFileAsync(archive, new FilePlan(source, entry.Path, entry.Size), name, cancellationToken);
        }
    }

    private async Task AddFileAsync(ZipArchive archive, FilePlan plan, string entryName, CancellationToken cancellationToken)
    {
        await using var file = await OpenAsync(plan);
        var target = archive.CreateEntry(entryName, CompressionLevel.Fastest);
        await using var stream = await target.OpenAsync(cancellationToken);
        await file.CopyToAsync(stream, cancellationToken);
    }

    public async Task<object> CheckOriginalsAsync(string projectId, CancellationToken cancellationToken, bool verifyContents = true)
    {
        var shared = Shared();
        await catalog.RequireProjectAsync(shared, projectId);
        var replayer = catalog.Project(shared, projectId);
        await replayer.RefreshAsync();
        var ids = replayer.Read(s => s.Uploads.Values.Where(s.HasActiveParent).Select(u => u.ItemId).ToArray());
        var issues = new List<ConsistencyIssue>();
        foreach (var id in ids)
        {
            cancellationToken.ThrowIfCancellationRequested();
            var (item, _) = await LocateAsync(projectId, id);
            Manifest manifest;
            try
            {
                manifest = await ReadManifestAsync(shared, projectId, id, item.ManifestDigest);
            }
            catch (UploadException e)
            {
                issues.Add(new ConsistencyIssue(id, "", e.Code));
                continue;
            }

            var root = Path.Combine(item.ItemDirectory, item.RootName);
            var entries = manifest.Entries;
            if (item.Kind == "directory" && entries.Count == 0) entries = [new ManifestEntry("", "directory", 0, null)];
            foreach (var entry in entries)
            {
                cancellationToken.ThrowIfCancellationRequested();
                var path = entry.Path.Length == 0 ? root : Path.Combine([root, .. entry.Path.Split('/')]);
                if (entry.EntryKind == "directory")
                {
                    if (!await SharedIo.RunAsync(() => Directory.Exists(path)))
                        issues.Add(new ConsistencyIssue(id, entry.Path, ErrorCodes.NotFound));
                    continue;
                }
                try
                {
                    await using var original = await OpenAsync(new FilePlan(path, item.RootName, entry.Size));
                    var wrongSize = original.Length != entry.Size;
                    var wrongContent = !wrongSize && verifyContents && !string.Equals(
                        Convert.ToHexString(await SHA256.HashDataAsync(original, cancellationToken)), entry.Sha256, StringComparison.OrdinalIgnoreCase);
                    if (wrongSize || wrongContent)
                        issues.Add(new ConsistencyIssue(id, entry.Path, ErrorCodes.UploadIncomplete));
                }
                catch (UploadException e)
                {
                    issues.Add(new ConsistencyIssue(id, entry.Path, e.Code));
                }
            }
        }
        return new { checkedItems = ids.Length, issues };
    }

    // Manifests never change once published, so the file names of a folder item are read once per digest.
    private readonly ConcurrentDictionary<string, string[]> _folderFiles = new();

    public const int MaxSearchHits = 200;

    // Finds items of the vehicle model's resource library by file name: the name of a single file, the name of an uploaded
    // folder, or the name of any file inside an uploaded folder. Withdrawn items never show up.
    public async Task<List<ResourceHit>> SearchResourcesAsync(string projectId, string query, string? folderId)
    {
        var shared = Shared();
        await catalog.RequireProjectAsync(shared, projectId);
        var items = await uploads.ListLibraryAsync(projectId);
        var replayer = catalog.Project(shared, projectId);
        var (folders, digests) = replayer.Read(s => (s.Folders.ToDictionary(f => f.Key, f => f.Value.Name), s.Uploads.ToDictionary(u => u.Key, u => u.Value.ManifestDigest)));

        var hits = new List<ResourceHit>();
        foreach (var item in items.Where(i => folderId is null || i.FolderId == folderId))
        {
            var matches = new List<string>();
            if (item.Kind == "directory")
            {
                foreach (var path in await FolderFilesAsync(shared, projectId, item.ItemId, digests[item.ItemId]))
                {
                    if (path.Split('/')[^1].Contains(query, StringComparison.OrdinalIgnoreCase) && matches.Count < 5) matches.Add(path);
                }
            }
            if (matches.Count > 0 || item.RootName.Contains(query, StringComparison.OrdinalIgnoreCase))
            {
                hits.Add(new ResourceHit(item, item.FolderId!, folders.GetValueOrDefault(item.FolderId!, ""), matches));
            }
        }
        return hits.OrderBy(h => h.FolderName, StringComparer.CurrentCultureIgnoreCase).ThenBy(h => h.Item.RootName, StringComparer.CurrentCultureIgnoreCase).Take(MaxSearchHits).ToList();
    }

    // Project-wide file search for the grouped search: ordinary library files and record originals by name, with the
    // context each opens in. An unreachable shared drive yields an empty, stale page instead of a failure.
    public async Task<(SearchPage<SearchFile> Page, bool Stale)> SearchFilesAsync(string projectId, string query, int page, int pageSize)
    {
        try
        {
            var shared = Shared();
            await catalog.RequireProjectAsync(shared, projectId);
            var library = await uploads.ListLibraryAsync(projectId);
            var originals = await uploads.ListRecordOriginalsAsync(projectId, null);
            var replayer = catalog.Project(shared, projectId);
            await replayer.RefreshAsync();
            var (folders, digests) = replayer.Read(s => (
                s.Folders.ToDictionary(f => f.Key, f => (f.Value.Name, f.Value.ParentId)),
                s.Uploads.ToDictionary(u => u.Key, u => u.Value.ManifestDigest)));

            List<string> PathOf(string folderId)
            {
                var path = new List<string>();
                for (var id = folderId; !string.IsNullOrEmpty(id) && folders.TryGetValue(id, out var f) && path.Count < 32; id = f.ParentId)
                {
                    path.Insert(0, f.Name);
                }
                return path;
            }

            var candidates = library.Where(i => i.RecordId is null)
                .Select(i => new SearchFile(i, SearchSources.Folder, null, null, null, null, i.FolderId, PathOf(i.FolderId!), []))
                .Concat(originals.Select(o => new SearchFile(o.Item, SearchSources.Record, o.RecordId, o.Vin, o.TestName, o.TestDate, o.Item.FolderId, o.Item.FolderId is { } folder ? PathOf(folder) : [], [])));
            var hits = new List<SearchFile>();
            foreach (var candidate in candidates)
            {
                var matches = new List<string>();
                if (candidate.Item.Kind == "directory")
                {
                    foreach (var path in await FolderFilesAsync(shared, projectId, candidate.Item.ItemId, digests[candidate.Item.ItemId]))
                    {
                        if (path.Split('/')[^1].Contains(query, StringComparison.OrdinalIgnoreCase) && matches.Count < 5) matches.Add(path);
                    }
                }
                if (matches.Count > 0 || candidate.Item.RootName.Contains(query, StringComparison.OrdinalIgnoreCase))
                {
                    hits.Add(candidate with { Matches = matches });
                }
            }
            var ordered = hits.OrderBy(h => h.Item.RootName, StringComparer.CurrentCultureIgnoreCase).ThenBy(h => h.Item.ItemId, StringComparer.Ordinal).ToList();
            return (new SearchPage<SearchFile>(ordered.Skip((page - 1) * pageSize).Take(pageSize).ToList(), ordered.Count, page, pageSize), false);
        }
        catch (SharedFolderException)
        {
            return (new SearchPage<SearchFile>([], 0, page, pageSize), true);
        }
    }

    private async Task<string[]> FolderFilesAsync(string shared, string projectId, string itemId, string digest)
    {
        if (_folderFiles.TryGetValue(digest, out var known)) return known;
        try
        {
            var manifest = await ReadManifestAsync(shared, projectId, itemId, digest);
            return _folderFiles[digest] = manifest.Entries.Where(e => e.EntryKind == "file").Select(e => e.Path).ToArray();
        }
        catch (UploadException)
        {
            // A missing or mismatching manifest hides the folder's inner files from the search; its own name still matches.
            return [];
        }
    }
    private static async Task<Manifest> ReadManifestAsync(string shared, string projectId, string itemId, string digest)
    {
        var path = Path.Combine(CommitLog.ProjectDirectory(shared, projectId), "manifests", itemId + ".json");
        var json = await SharedIo.RunAsync(() => File.Exists(path)
            ? File.ReadAllText(path)
            : throw new UploadException(ErrorCodes.NotFound, "The file list of this upload is missing on the shared drive."));
        if (ChangeStore.Digest(json) != digest)
        {
            throw new UploadException(ErrorCodes.UploadIncomplete, "The file list of this upload does not match what was published.");
        }
        return JsonSerializer.Deserialize<Manifest>(json, Json)!;
    }

    // The uploader or an administrator withdraws an item. It goes through the outbox like every other change, so it
    // is rechecked against the roster when published; the files stay where they are, only the download list changes.
    public async Task<UploadItemView> WithdrawAsync(Account account, TeamStatus me, string projectId, string itemId, string? clientOpId)
    {
        var (item, _) = await LocateAsync(projectId, itemId);
        if (me.Role != Roles.Admin && item.UploadedBy != me.MemberId)
        {
            throw new UploadException(ErrorCodes.Forbidden, "Only the uploader or an administrator can withdraw this upload.");
        }

        var opId = Guid.TryParse(clientOpId, out var parsed) ? parsed.ToString("N") : Guid.NewGuid().ToString("N");
        if (!item.Withdrawn)
        {
            if (outbox.List(account.Id).All(o => o.OpId != opId))
            {
                outbox.Enqueue(null, new OutboxOperation(opId, account.Id, me.MemberId, projectId, UploadActions.Withdraw, itemId, 0,
                    ChangeStore.Serialize(new WithdrawUpload(itemId)), OutboxStatus.Pending, 0, null, null, time.GetUtcNow()));
            }
            try
            {
                await engine.RunAsync();
            }
            catch (Exception e) when (e is not OperationCanceledException)
            {
                // Stays queued; the item shows that its withdrawal is waiting to sync.
                logger.LogWarning(e, "Immediate publish for withdrawal {OpId} of upload {ItemId} failed at stage upload-withdraw; withdrawal remains queued.", opId, itemId);
            }
            var saved = outbox.List(account.Id).First(o => o.OpId == opId);
            if (saved.Status == OutboxStatus.Conflict)
            {
                throw new UploadException(saved.LastErrorCode ?? ErrorCodes.Forbidden, "The withdrawal could not be published.");
            }
        }
        return (await uploads.ListAsync(account, projectId, item.ParentKind, item.ParentId)).First(v => v.ItemId == itemId);
    }
}
