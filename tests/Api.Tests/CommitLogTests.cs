using StlaTdm.Api.Storage.SharedFolder;

namespace StlaTdm.Api.Tests;

public class CommitLogTests : IDisposable
{
    private readonly TempDirectory _temp = new();

    private string Scope(string name = "scope") => Path.Combine(_temp.Path, name);

    private CommitLog Log(string name = "scope") => new(Scope(name));

    private static Task<AppendResult> Append(CommitLog log, string opId, string digest = "d1", TimeSpan? budget = null) =>
        log.AppendAsync(opId, "register", "target-" + opId, digest, "member-1", budget: budget);

    public void Dispose() => _temp.Dispose();

    [Fact]
    public async Task Recycle_actions_are_identifiable_to_older_readers_and_replay_with_legacy_receipts()
    {
        var log = Log();
        var first = await Append(log, "op-1");
        var recycled = await log.AppendAsync("op-2", "experiment.recycle", "target-op-1", "d2", "member-1");
        var bytes = File.ReadAllBytes(Path.Combine(Scope(), "commits.log"));
        Assert.Equal("STLC", System.Text.Encoding.ASCII.GetString(bytes, 0, 4));
        Assert.Equal("STL2", System.Text.Encoding.ASCII.GetString(bytes, CommitFormat.EncodedLength(first.Record), 4));
        Assert.Equal([first.Record, recycled.Record], (await log.ReadAsync()).Records);
    }

    [Fact]
    public async Task Receipts_are_numbered_without_gaps_and_can_be_read_back()
    {
        var log = Log();

        var first = await Append(log, "op-1");
        var second = await Append(log, "op-2");
        var read = await log.ReadAsync();

        Assert.Equal(1, first.Record.Seq);
        Assert.Equal(2, second.Record.Seq);
        Assert.Equal(CommitLogState.Ok, read.State);
        Assert.Equal(["op-1", "op-2"], read.Records.Select(r => r.OpId));
        Assert.True(second.Diagnostics.LockHeldMs >= 0);
    }

    [Fact]
    public async Task Repeating_an_operation_returns_the_original_receipt_and_never_duplicates()
    {
        var log = Log();
        var original = await Append(log, "op-1");

        var again = await Append(log, "op-1");

        Assert.True(again.Replayed);
        Assert.Equal(original.Record, again.Record);
        Assert.Single((await log.ReadAsync()).Records);
    }

    [Fact]
    public async Task Reusing_an_operation_id_for_different_content_is_a_conflict()
    {
        var log = Log();
        await Append(log, "op-1", digest: "aaa");

        var error = await Assert.ThrowsAsync<CommitConflictException>(() => Append(log, "op-1", digest: "bbb"));

        Assert.Equal(ErrorCodes.NameConflict, error.Code);
        Assert.Single((await log.ReadAsync()).Records);
    }

    [Fact]
    public async Task A_refused_validation_appends_nothing()
    {
        var log = Log();
        await Append(log, "op-1");

        await Assert.ThrowsAsync<CommitConflictException>(() => log.AppendAsync(
            "op-2", "edit", "t", "d", "m",
            validate: records => throw new CommitConflictException(ErrorCodes.VersionConflict, "stale")));

        Assert.Single((await log.ReadAsync()).Records);
    }

    [Fact]
    public async Task Many_simultaneous_publishers_each_get_exactly_one_receipt()
    {
        var log = Log();

        var results = await Task.WhenAll(Enumerable.Range(0, 8).Select(i => Task.Run(() => Append(log, $"op-{i}", budget: TimeSpan.FromSeconds(20)))));

        Assert.Equal(Enumerable.Range(1, 8).Select(i => (long)i), results.Select(r => r.Record.Seq).Order());
        var read = await log.ReadAsync();
        Assert.Equal(8, read.Records.Count);
        Assert.Equal(8, read.Records.Select(r => r.OpId).Distinct().Count());
    }

    [Fact]
    public async Task A_busy_log_makes_the_publisher_give_up_within_its_budget_and_the_retry_succeeds()
    {
        var log = Log();
        await Append(log, "op-1");
        var logFile = Path.Combine(Scope(), "commits.log");

        using (new FileStream(logFile, FileMode.Open, FileAccess.ReadWrite, FileShare.None))
        {
            var started = DateTime.UtcNow;
            await Assert.ThrowsAsync<CommitLockBusyException>(() => Append(log, "op-2", budget: TimeSpan.FromMilliseconds(300)));
            Assert.True(DateTime.UtcNow - started < TimeSpan.FromSeconds(5));
            await Assert.ThrowsAsync<CommitLockBusyException>(() => log.ReadAsync(TimeSpan.FromMilliseconds(100)));
        }

        var retried = await Append(log, "op-2");
        Assert.Equal(2, retried.Record.Seq);
    }

    [Fact]
    public async Task A_busy_project_does_not_block_another_project()
    {
        var busy = Log("project-a");
        var other = Log("project-b");
        await Append(busy, "op-1");

        using (new FileStream(Path.Combine(Scope("project-a"), "commits.log"), FileMode.Open, FileAccess.ReadWrite, FileShare.None))
        {
            var published = await Append(other, "op-9", budget: TimeSpan.FromMilliseconds(300));

            Assert.Equal(1, published.Record.Seq);
        }
    }

    [Fact]
    public async Task A_cut_off_last_record_is_dropped_by_the_next_writer_and_earlier_receipts_survive()
    {
        var log = Log();
        await Append(log, "op-1");
        await Append(log, "op-2");
        var logFile = Path.Combine(Scope(), "commits.log");
        var good = File.ReadAllBytes(logFile);
        var third = CommitFormat.Encode(new CommitRecord(3, "op-3", "register", "t", "d", "m", null, DateTimeOffset.UtcNow));
        File.WriteAllBytes(logFile, [.. good, .. third.AsSpan(0, third.Length - 5).ToArray()]);

        var torn = await log.ReadAsync();
        var appended = await Append(log, "op-3b");
        var after = await log.ReadAsync();

        Assert.Equal(CommitLogState.TornTail, torn.State);
        Assert.Equal(2, torn.Records.Count);
        Assert.Equal(3, appended.Record.Seq);
        Assert.Equal(CommitLogState.Ok, after.State);
        Assert.Equal(["op-1", "op-2", "op-3b"], after.Records.Select(r => r.OpId));
    }

    [Fact]
    public void Cutting_the_last_record_at_any_byte_is_a_torn_tail_never_a_corruption()
    {
        var first = CommitFormat.Encode(new CommitRecord(1, "op-1", "register", "t", "d", "m", null, DateTimeOffset.UtcNow));
        var second = CommitFormat.Encode(new CommitRecord(2, "op-2", "register", "t", "d", "m", null, DateTimeOffset.UtcNow));

        for (var cut = 1; cut < second.Length; cut++)
        {
            var contents = CommitFormat.Decode([.. first, .. second.AsSpan(0, cut).ToArray()]);

            Assert.Equal(CommitLogState.TornTail, contents.State);
            Assert.Single(contents.Records);
            Assert.Equal(first.Length, contents.ValidLength);
        }
    }

    [Fact]
    public async Task Damage_in_the_middle_pauses_publishing_and_leaves_the_log_untouched()
    {
        var log = Log();
        await Append(log, "op-1");
        await Append(log, "op-2");
        await Append(log, "op-3");
        var logFile = Path.Combine(Scope(), "commits.log");
        var bytes = File.ReadAllBytes(logFile);
        bytes[20] ^= 0xFF;
        File.WriteAllBytes(logFile, bytes);

        var read = await log.ReadAsync();
        var error = await Assert.ThrowsAsync<SharedFolderException>(() => Append(log, "op-4"));

        Assert.Equal(CommitLogState.Corrupt, read.State);
        Assert.Equal(ErrorCodes.LogCorrupt, error.Code);
        Assert.Equal(bytes, File.ReadAllBytes(logFile));
    }

    [Fact]
    public void A_valid_record_out_of_sequence_is_corruption()
    {
        var first = CommitFormat.Encode(new CommitRecord(1, "op-1", "register", "t", "d", "m", null, DateTimeOffset.UtcNow));
        var skipped = CommitFormat.Encode(new CommitRecord(3, "op-3", "register", "t", "d", "m", null, DateTimeOffset.UtcNow));

        var contents = CommitFormat.Decode([.. first, .. skipped]);

        Assert.Equal(CommitLogState.Corrupt, contents.State);
        Assert.Single(contents.Records);
    }

    [Fact]
    public void Project_directories_are_keyed_by_a_GUID_only()
    {
        var id = Guid.NewGuid().ToString("D");

        Assert.EndsWith(Path.Combine("projects", id), CommitLog.ProjectDirectory(@"Z:\TDM", id));
        Assert.Throws<ArgumentException>(() => CommitLog.ProjectDirectory(@"Z:\TDM", @"..\..\escape"));
    }

    [Fact]
    public async Task An_unreachable_share_is_reported_as_disconnected_not_as_a_busy_log()
    {
        var log = new CommitLog(Path.Combine(_temp.Path, "gone", "x"));
        Directory.CreateDirectory(Path.Combine(_temp.Path, "gone"));
        Directory.Delete(Path.Combine(_temp.Path, "gone"), true);
        File.WriteAllText(Path.Combine(_temp.Path, "gone"), "a file where the folder should be");

        var error = await Assert.ThrowsAnyAsync<Exception>(() => Append(log, "op-1"));

        Assert.IsType<SharedFolderException>(error);
    }
}
