using System.Text.Json;
using System.Text.Json.Serialization;
using StlaTdm.Api.Features.Catalog;
using StlaTdm.Api.Features.Experiments;
using StlaTdm.Api.Features.Uploads;
using StlaTdm.Api.Storage.SharedFolder;

namespace StlaTdm.Api.Tests;

// Snapshots, the receipt index, and position-based reads and appends, on a small invented scope.
public class SnapshotTests : IDisposable
{
    private readonly TempDirectory _temp = new();
    // A snapshot every 100 receipts keeps the runs short; the production interval is 1,000.
    private const int Every = 100;
    private const int Total = 230;

    [JsonObjectCreationHandling(JsonObjectCreationHandling.Populate)]
    public sealed class Counters
    {
        public Dictionary<string, int> Values { get; } = [];
    }

    private string Scope(string name = "scope") => Path.Combine(_temp.Path, name);

    private static ScopeReplayer<Counters> Replayer(string scope, int snapshotEvery = Every, bool load = true) =>
        new(scope, () => new Counters(), (state, receipt, body) => state.Values[body.GetProperty("key").GetString()!] = body.GetProperty("value").GetInt32(),
            snapshotEvery: snapshotEvery, loadSnapshots: load);

    private static Task<AppendResult> Publish(ScopeReplayer<Counters> replayer, int i, string prefix = "op")
    {
        var opId = $"{prefix}-{i:D6}";
        var digest = replayer.Changes.Write(opId, JsonSerializer.Serialize(new { key = "k" + i % 50, value = i }));
        return replayer.AppendAsync(opId, "set", "k" + i % 50, digest, "member-1");
    }

    // Publishes `count` receipts, catching the writer up now and then, as a running program does.
    private static async Task FillAsync(ScopeReplayer<Counters> writer, int count, string prefix = "op")
    {
        for (var i = 1; i <= count; i++)
        {
            await Publish(writer, i, prefix);
            if (i % 10 == 0) await writer.RefreshAsync();
        }
        await writer.RefreshAsync();
    }

    private static async Task WaitForSnapshotsAsync(string scope, int count, int format = SnapshotStore.Format)
    {
        var directory = SnapshotStore.Directory(scope, format);
        for (var i = 0; i < 200; i++)
        {
            if (Directory.Exists(directory) && Directory.GetFiles(directory, "*.snap").Length >= count) return;
            await Task.Delay(50);
        }
        Assert.Fail($"Expected {count} snapshots in {directory}.");
    }

    private static Dictionary<string, int> ValuesOf(ScopeReplayer<Counters> replayer) => replayer.Read(s => new Dictionary<string, int>(s.Values));

    public void Dispose() => _temp.Dispose();

    [Fact]
    public async Task Record_original_placement_and_upload_history_rebuild_old_receipts_and_survive_a_new_snapshot()
    {
        var scope = Scope();
        var legacy = new ScopeReplayer<ProjectScopeState>(scope, () => new(), (state, receipt, body) =>
        {
            CatalogReducers.ApplyProject(state, receipt, body);
            foreach (var item in state.Uploads.Values) item.ProjectFolderId = null;
            foreach (var record in state.Experiments.Values) record.History.RemoveAll(h => h.Kind is HistoryKinds.Uploaded or HistoryKinds.Withdrawn);
        }, snapshotEvery: 1, snapshotFormat: 4);
        async Task Publish(string action, string id, object body)
        {
            var opId = Guid.NewGuid().ToString("N");
            var digest = legacy.Changes.Write(opId, ChangeStore.Serialize(body));
            await legacy.AppendAsync(opId, action, id, digest, "uploader");
            await legacy.RefreshAsync();
        }
        await Publish(ExperimentActions.Create, "record-123", new CreateExperiment("record-123", "", "submitter", null, new ExperimentFields(Name: "Cold", Vin: "A1")));
        await Publish(UploadActions.Publish, "upload", new PublishUpload("upload", UploadParents.Experiment, "record-123", "file", "run.7z", 3, 1, "digest", "capture comment", "uploader"));
        await Publish(UploadActions.Move, "upload", new MoveUpload("upload", "folder"));
        await Publish(UploadActions.Withdraw, "upload", new WithdrawUpload("upload"));
        await WaitForSnapshotsAsync(scope, 1, 4);
        var current = new ScopeReplayer<ProjectScopeState>(scope, () => new(), CatalogReducers.ApplyProject, snapshotEvery: 1, snapshotFormat: ProjectScopeState.SnapshotFormat);
        var rebuilt = await current.RefreshAsync();
        Assert.Equal(("record-123", "folder", true), (rebuilt.Uploads["upload"].ParentId, rebuilt.Uploads["upload"].ProjectFolderId, rebuilt.Uploads["upload"].Withdrawn));
        Assert.Equal(["registered", "uploaded", "withdrawn"], rebuilt.Experiments["record-123"].History.Select(h => h.Kind).ToArray());
        Assert.Equal("capture comment", rebuilt.Experiments["record-123"].History[1].Changes.Single(c => c.Field == "comment").After);
        await WaitForSnapshotsAsync(scope, 1, ProjectScopeState.SnapshotFormat);
        foreach (var file in Directory.GetFiles(Path.Combine(scope, "changes"))) File.Delete(file);
        var restarted = new ScopeReplayer<ProjectScopeState>(scope, () => new(), CatalogReducers.ApplyProject, snapshotFormat: ProjectScopeState.SnapshotFormat);
        var restored = await restarted.RefreshAsync();
        Assert.Equal("folder", restored.Uploads["upload"].ProjectFolderId);
        Assert.Equal(["registered", "uploaded", "withdrawn"], restored.Experiments["record-123"].History.Select(h => h.Kind).ToArray());
    }

    [Fact]
    public async Task A_project_recovers_a_named_test_that_a_legacy_snapshot_skipped()
    {
        var scope = Scope();
        var legacy = new ScopeReplayer<Counters>(scope, () => new Counters(), (_, _, _) => { }, snapshotEvery: 1);
        var test = TestDefinition.For("category", "Empty named test");
        const string opId = "create-test";
        var digest = legacy.Changes.Write(opId, ChangeStore.Serialize(test));
        await legacy.AppendAsync(opId, CatalogActions.TestCreate, test.Id, digest, "member-1");
        await legacy.RefreshAsync();
        await WaitForSnapshotsAsync(scope, 1);

        var writer = new ScopeReplayer<ProjectScopeState>(scope, () => new(), CatalogReducers.ApplyProject,
            snapshotEvery: 1, snapshotFormat: ProjectScopeState.SnapshotFormat);
        Assert.Equal(test, Assert.Single((await writer.RefreshAsync()).Tests.Values));
        await WaitForSnapshotsAsync(scope, 1, ProjectScopeState.SnapshotFormat);

        File.Delete(Path.Combine(scope, "changes", opId + ".json"));
        var restarted = new ScopeReplayer<ProjectScopeState>(scope, () => new(), CatalogReducers.ApplyProject,
            snapshotFormat: ProjectScopeState.SnapshotFormat);
        Assert.Equal(test, Assert.Single((await restarted.RefreshAsync()).Tests.Values));
    }

    [Fact]
    public async Task A_catalog_rebuilds_descriptions_skipped_by_legacy_snapshots()
    {
        var scope = Scope();
        var legacy = new ScopeReplayer<CatalogState>(scope, () => new(), (state, receipt, body) =>
        {
            var oldBody = JsonSerializer.SerializeToElement(new
            {
                id = body.GetProperty("id").GetString(),
                name = body.GetProperty("name").GetString(),
                directoryName = body.GetProperty("directoryName").GetString(),
            });
            CatalogReducers.ApplyCatalog(state, receipt, oldBody);
        }, snapshotEvery: 1);
        const string opId = "create-project";
        const string description = "Winter calibration";
        var digest = legacy.Changes.Write(opId, ChangeStore.Serialize(new CreatePayload("project", null, "Winter", "Winter", description)));
        await legacy.AppendAsync(opId, CatalogActions.ProjectCreate, "project", digest, "member-1");
        Assert.Null((await legacy.RefreshAsync()).Projects["project"].Description);
        await WaitForSnapshotsAsync(scope, 1);

        var writer = new ScopeReplayer<CatalogState>(scope, () => new(), CatalogReducers.ApplyCatalog,
            snapshotEvery: 1, snapshotFormat: CatalogState.SnapshotFormat);
        Assert.Equal(description, (await writer.RefreshAsync()).Projects["project"].Description);
        await WaitForSnapshotsAsync(scope, 1, CatalogState.SnapshotFormat);

        File.Delete(Path.Combine(scope, "changes", opId + ".json"));
        var restarted = new ScopeReplayer<CatalogState>(scope, () => new(), CatalogReducers.ApplyCatalog,
            snapshotFormat: CatalogState.SnapshotFormat);
        Assert.Equal(description, (await restarted.RefreshAsync()).Projects["project"].Description);
    }

    [Fact]
    public async Task A_new_reader_continues_from_the_newest_snapshot_and_matches_a_full_replay()
    {
        var scope = Scope();
        var writer = Replayer(scope);
        await FillAsync(writer, Total);
        await WaitForSnapshotsAsync(scope, 2);

        var full = Replayer(scope, snapshotEvery: 0, load: false);
        await full.RefreshAsync();
        var fast = Replayer(scope, snapshotEvery: 0);
        await fast.RefreshAsync();

        Assert.Equal(Total, full.Applied);
        Assert.Equal(Total, fast.Applied);
        Assert.Equal(full.Position, fast.Position);
        Assert.Equal(ValuesOf(full), ValuesOf(fast));

        // The history before the newest snapshot is not needed any more: remove those change files.
        for (var i = 1; i <= 200; i++) File.Delete(Path.Combine(scope, "changes", $"op-{i:D6}.json"));
        var again = Replayer(scope, snapshotEvery: 0);
        await again.RefreshAsync();
        Assert.Equal(ValuesOf(full), ValuesOf(again));
        await Assert.ThrowsAsync<SharedFolderException>(() => Replayer(scope, snapshotEvery: 0, load: false).RefreshAsync());
    }

    [Fact]
    public async Task Catching_up_reads_only_what_is_new_and_an_append_reads_only_the_tail_under_the_lock()
    {
        var scope = Scope();
        var writer = Replayer(scope);
        await FillAsync(writer, Total);
        var logLength = new FileInfo(Path.Combine(scope, "commits.log")).Length;
        // The position the writer holds is exactly the end of the log, so the next append reads nothing of the history.
        Assert.Equal(logLength, writer.Position.Offset);

        var fresh = await Publish(writer, Total + 1);
        var old = await Publish(writer, 10);

        Assert.False(fresh.Replayed);
        Assert.Equal(Total + 1, fresh.Record.Seq);
        Assert.InRange(fresh.Diagnostics.BytesRead, 0, 1_000);
        Assert.True(logLength > 20_000);
        // An operation older than every snapshot is recognised from the receipt index, without reading history.
        Assert.True(old.Replayed);
        Assert.Equal(10, old.Record.Seq);
        Assert.InRange(old.Diagnostics.BytesRead, 0, 1_000);
        var digest = writer.Changes.Write("op-000010", JsonSerializer.Serialize(new { key = "k10", value = 10 }));
        await Assert.ThrowsAsync<CommitConflictException>(() => writer.AppendAsync("op-000010", "set", "k10", digest + "0", "member-1"));
    }

    [Fact]
    public async Task A_damaged_snapshot_is_skipped_for_an_older_one_and_then_for_a_full_replay()
    {
        var scope = Scope();
        var writer = Replayer(scope);
        await FillAsync(writer, Total);
        await WaitForSnapshotsAsync(scope, 2);
        var expected = ValuesOf(writer);
        var files = Directory.GetFiles(SnapshotStore.Directory(scope), "*.snap").Order(StringComparer.Ordinal).ToArray();

        File.WriteAllText(files[1], File.ReadAllText(files[1]).Replace("k7", "kX"));
        var older = Replayer(scope, snapshotEvery: 0);
        await older.RefreshAsync();
        Assert.Equal(expected, ValuesOf(older));

        File.WriteAllText(files[0], "not a snapshot");
        var none = Replayer(scope, snapshotEvery: 0);
        await none.RefreshAsync();
        Assert.Equal(expected, ValuesOf(none));
        Assert.Equal(Total, none.Applied);
    }

    [Fact]
    public async Task A_snapshot_of_another_log_is_not_trusted()
    {
        var a = Scope("a");
        var b = Scope("b");
        var writerA = Replayer(a);
        await FillAsync(writerA, 110, "a");
        await WaitForSnapshotsAsync(a, 1);
        var writerB = Replayer(b, snapshotEvery: 0);
        await FillAsync(writerB, 110, "b");
        Directory.CreateDirectory(SnapshotStore.Directory(b));
        foreach (var file in Directory.GetFiles(SnapshotStore.Directory(a))) File.Copy(file, Path.Combine(SnapshotStore.Directory(b), Path.GetFileName(file)));

        var reader = Replayer(b, snapshotEvery: 0);
        await reader.RefreshAsync();

        Assert.Equal(ValuesOf(writerB), ValuesOf(reader));
        Assert.NotNull(reader.FindReceipt("b-000005"));
        Assert.Null(reader.FindReceipt("a-000005"));
    }

    [Fact]
    public async Task A_reader_whose_log_was_replaced_by_a_shorter_one_starts_over()
    {
        var scope = Scope();
        var writer = Replayer(scope, snapshotEvery: 0);
        await FillAsync(writer, 80);
        var reader = Replayer(scope, snapshotEvery: 0);
        await reader.RefreshAsync();
        var logPath = Path.Combine(scope, "commits.log");
        var kept = CommitFormat.Decode(File.ReadAllBytes(logPath)).Records.Take(30).ToList();
        File.WriteAllBytes(logPath, kept.SelectMany(CommitFormat.Encode).ToArray());

        await reader.RefreshAsync();

        Assert.Equal(30, reader.Applied);
        var expected = Replayer(scope, snapshotEvery: 0, load: false);
        await expected.RefreshAsync();
        Assert.Equal(ValuesOf(expected), ValuesOf(reader));
    }

    [Fact]
    public async Task Writers_that_are_behind_each_other_still_number_the_receipts_without_gaps()
    {
        var scope = Scope();
        var first = Replayer(scope, snapshotEvery: 0);
        var second = Replayer(scope, snapshotEvery: 0);

        for (var i = 1; i <= 30; i++)
        {
            var who = i % 3 == 0 ? second : first;
            var seen = new List<long>();
            var opId = $"op-{i:D6}";
            var digest = who.Changes.Write(opId, JsonSerializer.Serialize(new { key = "k", value = i }));
            var result = await who.AppendAsync(opId, "set", "k", digest, "member-1", receipts => seen.AddRange(receipts.Select(r => r.Seq)));
            Assert.Equal(i, result.Record.Seq);
            // The validator sees only what arrived since this writer last caught up.
            Assert.All(seen, seq => Assert.True(seq > who.Applied));
            if (i % 7 == 0) await who.RefreshAsync();
        }

        await first.RefreshAsync();
        await second.RefreshAsync();
        Assert.Equal(30, first.Applied);
        Assert.Equal(ValuesOf(first), ValuesOf(second));
    }

    [Fact]
    public async Task A_cut_off_record_at_the_end_is_dropped_by_the_next_append_that_reads_from_a_position()
    {
        var scope = Scope();
        var writer = Replayer(scope, snapshotEvery: 0);
        await FillAsync(writer, 40);
        var logPath = Path.Combine(scope, "commits.log");
        var before = new FileInfo(logPath).Length;
        await using (var stream = new FileStream(logPath, FileMode.Append, FileAccess.Write, FileShare.Read))
        {
            await stream.WriteAsync(CommitFormat.Encode(new CommitRecord(41, "op-lost", "set", "k", "d", "member-1", null, DateTimeOffset.UtcNow)).AsMemory(0, 20));
        }

        var result = await Publish(writer, 41);

        Assert.Equal(41, result.Record.Seq);
        var contents = CommitFormat.Decode(File.ReadAllBytes(logPath));
        Assert.Equal(CommitLogState.Ok, contents.State);
        Assert.Equal(41, contents.Records.Count);
        Assert.True(new FileInfo(logPath).Length > before);
    }
}
