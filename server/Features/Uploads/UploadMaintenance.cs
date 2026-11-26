using System.Text.Json;
using StlaTdm.Api.Features.Catalog;
using StlaTdm.Api.Features.Sync;
using StlaTdm.Api.Features.Team;
using StlaTdm.Api.Features.Workspace;
using StlaTdm.Api.Storage.SharedFolder;

namespace StlaTdm.Api.Features.Uploads;

public sealed record TakeoverReport(int Closed, int Completed, int NeedsAttention, int Waiting);

public sealed record AttentionItem(string OpId, string ItemId, string MemberId, string Code, DateTimeOffset At);

public sealed record StagingFolder(string ItemId, int Files, long Bytes, DateTimeOffset LastWrite, bool HasIntent, bool Published);

public sealed record MaintenanceView(List<AttentionItem> Attention, List<StagingFolder> Staging);

public sealed record CleanupReport(List<string> Removed, int Kept);

// Finishes publishes that another computer left unfinished, and reclaims staging folders nobody will use again.
public sealed class UploadMaintenance(CatalogService catalog, UploadPublishHandler publisher, WorkspaceStore workspace, TimeProvider time)
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    private string Shared() =>
        workspace.Get()?.SharedPath ?? throw new SharedFolderException(ErrorCodes.SharedDisconnected, "No shared folder is configured.");

    // Looks at every publish intent of the project that has no receipt yet. The original member stays the actor of the
    // receipt; the taking-over member is recorded next to it. Anything that cannot be finished safely is kept and listed
    // for an administrator, and later runs look at it again.
    public async Task<TakeoverReport> TakeOverAsync(string projectId, string takerMemberId)
    {
        var shared = Shared();
        await catalog.RequireProjectAsync(shared, projectId);
        var control = CommitLog.ProjectDirectory(shared, projectId);
        var intents = Path.Combine(control, "intents");
        var files = await SharedIo.RunAsync(() => Directory.Exists(intents)
            ? Directory.GetFiles(intents, "*.json").Where(f => !f.EndsWith(".attention.json", StringComparison.OrdinalIgnoreCase)).Order().ToArray()
            : []);

        int closed = 0, completed = 0, attention = 0, waiting = 0;
        foreach (var file in files)
        {
            var opId = Path.GetFileNameWithoutExtension(file);
            var intent = await SharedIo.RunAsync(() => ReadIntent(file));
            if (intent is null || intent.OpId != opId)
            {
                await SharedIo.RunAsync(() => Mark(control, opId, "", "", "intent-unreadable"));
                attention++;
                continue;
            }

            try
            {
                var log = await catalog.Project(shared, projectId).Log.ReadAsync();
                if (log.State == CommitLogState.Corrupt)
                {
                    throw new SharedFolderException(ErrorCodes.LogCorrupt, "The publish log is damaged; publishing to this project is paused.");
                }
                if (log.Records.Any(r => r.OpId == opId))
                {
                    await SharedIo.RunAsync(() => UploadPublishHandler.Close(control, opId, UploadService.StagingRoot(shared, projectId, intent.ItemId)));
                    closed++;
                    continue;
                }
                await publisher.FinishAsync(new PendingPublish(opId, intent.Scope, intent.TargetId, intent.MemberId, intent.DeviceId, intent.LocalAccountId, intent.Payload), shared, takerMemberId);
                completed++;
            }
            catch (CommitConflictException e)
            {
                await SharedIo.RunAsync(() => Mark(control, opId, intent.ItemId, intent.MemberId, e.Code));
                attention++;
            }
            catch (Exception e) when (e is CommitLockBusyException || e is SharedFolderException { Code: not ErrorCodes.LogCorrupt })
            {
                waiting++;
            }
        }
        return new TakeoverReport(closed, completed, attention, waiting);
    }

    public async Task<MaintenanceView> ViewAsync(string projectId)
    {
        var shared = Shared();
        await catalog.RequireProjectAsync(shared, projectId);
        var control = CommitLog.ProjectDirectory(shared, projectId);
        var replayer = catalog.Project(shared, projectId);
        await replayer.RefreshAsync();
        var published = replayer.Read(s => s.Uploads.Keys.ToHashSet());
        return await SharedIo.RunAsync(() =>
        {
            var attention = Directory.Exists(Path.Combine(control, "intents"))
                ? Directory.GetFiles(Path.Combine(control, "intents"), "*.attention.json")
                    .Select(f => TryRead<AttentionItem>(f)).OfType<AttentionItem>().OrderBy(a => a.At).ToList()
                : [];
            return new MaintenanceView(attention, Folders(control, published));
        });
    }

    // Only folders that are certainly finished with are removed: published items leave nothing worth keeping in staging,
    // and an unpublished one needs no pending intent, no open file, and no recent write. The age limit is a safety margin
    // on top of those checks, not the proof; clocks of different computers may differ.
    public async Task<CleanupReport> CleanupStagingAsync(string projectId, TimeSpan minAge)
    {
        var shared = Shared();
        await catalog.RequireProjectAsync(shared, projectId);
        var control = CommitLog.ProjectDirectory(shared, projectId);
        var replayer = catalog.Project(shared, projectId);
        await replayer.RefreshAsync();
        var published = replayer.Read(s => s.Uploads.Keys.ToHashSet());
        var now = time.GetUtcNow();
        return await SharedIo.RunAsync(() =>
        {
            var removed = new List<string>();
            var kept = 0;
            foreach (var folder in Folders(control, published))
            {
                var path = UploadService.StagingRoot(shared, projectId, folder.ItemId);
                var reclaim = !folder.HasIntent && (folder.Published || (now - folder.LastWrite >= minAge && !InUse(path)));
                if (!reclaim)
                {
                    kept++;
                    continue;
                }
                UploadPublishHandler.TryDeleteDirectory(path);
                if (Directory.Exists(path)) kept++;
                else removed.Add(folder.ItemId);
            }
            return new CleanupReport(removed, kept);
        }, TimeSpan.FromSeconds(60));
    }

    private static List<StagingFolder> Folders(string control, HashSet<string> published)
    {
        var root = Path.Combine(control, "staging");
        if (!Directory.Exists(root)) return [];
        var intentItems = IntentItems(control);
        var folders = new List<StagingFolder>();
        foreach (var directory in Directory.GetDirectories(root))
        {
            var files = new DirectoryInfo(directory).EnumerateFiles("*", SearchOption.AllDirectories).ToList();
            var itemId = Path.GetFileName(directory);
            var last = files.Count == 0 ? Directory.GetLastWriteTimeUtc(directory) : files.Max(f => f.LastWriteTimeUtc);
            folders.Add(new StagingFolder(itemId, files.Count, files.Sum(f => f.Length), new DateTimeOffset(last, TimeSpan.Zero), intentItems.Contains(itemId), published.Contains(itemId)));
        }
        return folders;
    }

    private static HashSet<string> IntentItems(string control)
    {
        var directory = Path.Combine(control, "intents");
        return Directory.Exists(directory)
            ? Directory.GetFiles(directory, "*.json").Where(f => !f.EndsWith(".attention.json", StringComparison.OrdinalIgnoreCase))
                .Select(ReadIntent).OfType<PublishIntent>().Select(i => i.ItemId).ToHashSet()
            : [];
    }

    // A file that cannot be opened for exclusive reading is being written right now.
    private static bool InUse(string directory)
    {
        foreach (var file in new DirectoryInfo(directory).EnumerateFiles("*", SearchOption.AllDirectories).OrderByDescending(f => f.LastWriteTimeUtc).Take(20))
        {
            try
            {
                using var stream = new FileStream(file.FullName, FileMode.Open, FileAccess.Read, FileShare.None);
            }
            catch (IOException)
            {
                return true;
            }
        }
        return false;
    }

    private void Mark(string control, string opId, string itemId, string memberId, string code)
    {
        var path = Path.Combine(control, "intents", opId + ".attention.json");
        var json = JsonSerializer.Serialize(new AttentionItem(opId, itemId, memberId, code, time.GetUtcNow()), Json);
        var temp = path + "." + Guid.NewGuid().ToString("N") + ".tmp";
        File.WriteAllText(temp, json);
        File.Move(temp, path, overwrite: true);
    }

    private static PublishIntent? ReadIntent(string path) => TryRead<PublishIntent>(path);

    private static T? TryRead<T>(string path) where T : class
    {
        try
        {
            return JsonSerializer.Deserialize<T>(File.ReadAllText(path), Json);
        }
        catch (JsonException)
        {
            return null;
        }
    }
}
