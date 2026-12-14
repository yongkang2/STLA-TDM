using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Data.Sqlite;
using Microsoft.Extensions.DependencyInjection;
using StlaTdm.Api.Features.Sync;
using StlaTdm.Api.Features.Team;
using StlaTdm.Api.Storage.SharedFolder;

namespace StlaTdm.Api.Tests;

public class BusyBackoffTests
{
    [Theory]
    [InlineData(0.0)]
    [InlineData(0.5)]
    [InlineData(1.0)]
    public void Lock_busy_backs_off_from_one_minute_to_two_with_jitter_and_never_beyond_the_cap(double jitter)
    {
        var first = BusyBackoff.Next(1, jitter).TotalSeconds;
        var later = BusyBackoff.Next(5, jitter).TotalSeconds;

        Assert.InRange(first, 48, 72);
        Assert.InRange(later, 96, 120);
    }

    [Fact]
    public void Normal_polling_is_every_25_to_35_seconds()
    {
        Assert.Equal(25, BusyBackoff.Polling(0).TotalSeconds);
        Assert.Equal(35, BusyBackoff.Polling(1).TotalSeconds);
    }
}

public class SyncTests : IDisposable
{
    private readonly TempDirectory _share = new();
    private readonly List<Computer> _computers = [];

    private async Task<Computer> ApprovedAdminAsync()
    {
        var admin = await Computer.StartAsync("Admin Ada", _share.Path);
        _computers.Add(admin);
        await admin.CreateTeamAsync();
        return admin;
    }

    private static OutboxOperation Op(Computer computer, string? scope = null, string? opId = null, string payload = "{}") =>
        new(opId ?? Guid.NewGuid().ToString("N"), computer.AccountId, null, scope ?? Guid.NewGuid().ToString("D"),
            TestOperationHandler.TestAction, Guid.NewGuid().ToString("N"), 0, payload, OutboxStatus.Pending, 0, null, null, DateTimeOffset.UtcNow);

    private static OutboxStore Outbox(Computer c) => c.Services.GetRequiredService<OutboxStore>();
    private static SyncEngine Engine(Computer c) => c.Services.GetRequiredService<SyncEngine>();

    public void Dispose()
    {
        foreach (var computer in _computers)
        {
            computer.Dispose();
        }
        _share.Dispose();
    }

    [Fact]
    public async Task A_draft_and_its_operation_are_saved_together_or_not_at_all()
    {
        var admin = await ApprovedAdminAsync();
        var outbox = Outbox(admin);
        var first = Op(admin, opId: "op-1");
        outbox.Enqueue(new Draft("d1", admin.AccountId, first.TargetId, "registration", "{}"), first);

        var duplicate = Op(admin, opId: "op-1");
        Assert.ThrowsAny<SqliteException>(() => outbox.Enqueue(new Draft("d2", admin.AccountId, duplicate.TargetId, "registration", "{}"), duplicate));

        Assert.Equal(1, outbox.DraftCount(admin.AccountId));
        Assert.Single(outbox.List(admin.AccountId));
    }

    [Fact]
    public async Task Queued_operations_are_published_in_saved_order_and_marked_with_their_receipts()
    {
        var admin = await ApprovedAdminAsync();
        var project = Guid.NewGuid().ToString("D");
        foreach (var id in new[] { "op-a", "op-b", "op-c" })
        {
            Outbox(admin).Enqueue(null, Op(admin, project, id));
        }

        var result = await Engine(admin).RunAsync();

        Assert.Equal(3, result.Published);
        Assert.Equal(["op-a", "op-b", "op-c"], admin.Factory.Handler.Published);
        var done = Outbox(admin).List(admin.AccountId, OutboxStatus.Published);
        Assert.Equal([1L, 2L, 3L], done.Select(o => o.ReceiptSeq!.Value));
        Assert.NotNull(Engine(admin).LastSuccessAt());
    }

    [Fact]
    public async Task A_commit_whose_acknowledgement_was_lost_is_published_only_once_when_retried()
    {
        var admin = await ApprovedAdminAsync();
        var project = Guid.NewGuid().ToString("D");
        Outbox(admin).Enqueue(null, Op(admin, project, "op-1"));
        var crashed = false;
        admin.Factory.Handler.Override = operation =>
        {
            if (crashed) return null;
            crashed = true;
            return CrashAfterCommit(admin, operation);
        };

        await Assert.ThrowsAsync<InvalidOperationException>(() => Engine(admin).RunAsync());
        Assert.Single(Outbox(admin).List(admin.AccountId, OutboxStatus.Pending));

        var retry = await Engine(admin).RunAsync();

        Assert.Equal(1, retry.Published);
        var log = await new CommitLog(CommitLog.ProjectDirectory(_share.Path, project)).ReadAsync();
        Assert.Single(log.Records);
    }

    [Fact]
    public async Task Lock_disconnect_and_late_callbacks_preserve_order_and_receipts()
    {
        var admin = await ApprovedAdminAsync();
        var queue = Outbox(admin);
        var scope = Guid.NewGuid().ToString("D");
        foreach (var id in new[] { "first", "second" }) queue.Enqueue(null, Op(admin, scope, id));
        foreach (var busy in new[] { true, false })
        {
            admin.Factory.Handler.Override = _ => Task.FromResult<PublishOutcome>(
                new PublishOutcome.Retry(busy ? ErrorCodes.LockBusy : ErrorCodes.SharedDisconnected, LockBusy: busy));
            var result = await Engine(admin).RunAsync();
            Assert.Equal(busy, result.LockBusy);
            Assert.Equal(!busy, result.Offline);
            Assert.Empty(admin.Factory.Handler.Published);
        }
        admin.Factory.Handler.Override = null;
        Assert.Equal(2, (await Engine(admin).RunAsync()).Published);
        var before = queue.List();
        Assert.Equal([2, 0], before.Select(o => o.Attempts));
        queue.SetStatus("first", OutboxStatus.Pending);
        queue.MarkConflict("first", ErrorCodes.NameConflict);
        queue.RecordAttempt("first", ErrorCodes.LockBusy);
        queue.MarkPublished("first", 999);
        Assert.Equal(before, queue.List());
        Assert.Equal(0, (await Engine(admin).RunAsync()).Published);
        Assert.Equal(["first", "second"], admin.Factory.Handler.Published);
    }

    [Fact]
    public async Task Claim_reads_only_the_requested_payload_and_releases_the_gate_on_failure()
    {
        var admin = await ApprovedAdminAsync();
        var queue = Outbox(admin);
        queue.Enqueue(null, Op(admin, opId: "target"));
        queue.Enqueue(null, Op(admin, opId: "other", payload: new string('x', 1_000_000)));
        using var db = admin.Services.GetRequiredService<StlaTdm.Api.Storage.StorageContext>().Database.OpenConnection();
        using var fault = db.CreateCommand();
        fault.CommandText = "UPDATE outbox SET created_at='invalid' WHERE op_id='target'";
        fault.ExecuteNonQuery();
        await Assert.ThrowsAsync<FormatException>(() => queue.ClaimAsync("target"));
        fault.CommandText = "UPDATE outbox SET created_at=updated_at WHERE op_id='target'";
        fault.ExecuteNonQuery();
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(5));
        using (var warm = await queue.ClaimAsync("target", timeout.Token)) Assert.NotNull(warm);
        // A full queue read would allocate at least 2 MB for the unrelated UTF-16 string.
        var before = GC.GetAllocatedBytesForCurrentThread();
        using var claim = await queue.ClaimAsync("target", timeout.Token);
        var allocated = GC.GetAllocatedBytesForCurrentThread() - before;
        Assert.Equal("target", claim!.Operation.OpId);
        Assert.InRange(allocated, 0L, 500_000L);
    }

    private static async Task<PublishOutcome> CrashAfterCommit(Computer computer, OutboxOperation operation)
    {
        var shared = computer.Services.GetRequiredService<StlaTdm.Api.Features.Workspace.WorkspaceStore>().Get()!.SharedPath;
        await new CommitLog(CommitLog.ProjectDirectory(shared, operation.Scope)).AppendAsync(operation.OpId, operation.Action, operation.TargetId,
            System.Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(operation.Payload))), "m");
        throw new InvalidOperationException("simulated crash before the outbox row was updated");
    }

    [Fact]
    public async Task A_busy_log_keeps_the_operation_queued_and_later_ones_of_that_scope_wait_but_other_scopes_go_on()
    {
        var admin = await ApprovedAdminAsync();
        var busyProject = Guid.NewGuid().ToString("D");
        var freeProject = Guid.NewGuid().ToString("D");
        Outbox(admin).Enqueue(null, Op(admin, busyProject, "busy-1"));
        Outbox(admin).Enqueue(null, Op(admin, busyProject, "busy-2"));
        Outbox(admin).Enqueue(null, Op(admin, freeProject, "free-1"));
        admin.Factory.Handler.Override = operation =>
            operation.Scope == busyProject ? Task.FromResult<PublishOutcome>(new PublishOutcome.Retry("lock-busy", LockBusy: true)) : null;

        var result = await Engine(admin).RunAsync();

        Assert.True(result.LockBusy);
        Assert.Equal(1, result.Published);
        Assert.Equal(2, result.Pending);
        var queued = Outbox(admin).List(admin.AccountId, OutboxStatus.Pending);
        Assert.Equal(["busy-1", "busy-2"], queued.Select(o => o.OpId));
        Assert.Equal(1, queued[0].Attempts);
        Assert.Equal(0, queued[1].Attempts);
    }

    [Fact]
    public async Task A_conflicting_operation_is_set_aside_without_stopping_the_others()
    {
        var admin = await ApprovedAdminAsync();
        var project = Guid.NewGuid().ToString("D");
        Outbox(admin).Enqueue(null, Op(admin, project, "stale"));
        Outbox(admin).Enqueue(null, Op(admin, project, "fine"));
        admin.Factory.Handler.Override = operation =>
            operation.OpId == "stale" ? Task.FromResult<PublishOutcome>(new PublishOutcome.Conflict(ErrorCodes.VersionConflict)) : null;

        var result = await Engine(admin).RunAsync();

        Assert.Equal(1, result.Conflicts);
        Assert.Equal(1, result.Published);
        var conflict = Assert.Single(Outbox(admin).List(admin.AccountId, OutboxStatus.Conflict));
        Assert.Equal("stale", conflict.OpId);
        Assert.Equal(ErrorCodes.VersionConflict, conflict.LastErrorCode);
    }

    [Fact]
    public async Task An_unreachable_share_leaves_everything_queued_until_it_returns()
    {
        var admin = await ApprovedAdminAsync();
        Outbox(admin).Enqueue(null, Op(admin, opId: "op-1"));
        Assert.Equal(TeamStates.Approved, await admin.StateAsync());

        var hidden = _share.Path + "-offline";
        Directory.Move(_share.Path, hidden);
        var offline = await Engine(admin).RunAsync();
        Directory.Move(hidden, _share.Path);
        var online = await Engine(admin).RunAsync();

        Assert.True(offline.Offline);
        Assert.Equal(0, offline.Published);
        Assert.Equal(1, online.Published);
    }

    [Fact]
    public async Task A_revoked_computer_keeps_its_drafts_publishes_nothing_and_resumes_after_new_approval()
    {
        var admin = await ApprovedAdminAsync();
        var engineer = await Computer.StartAsync("Engineer Eve", _share.Path);
        _computers.Add(engineer);
        await engineer.JoinAsync();
        await admin.ApproveAsync(Assert.Single(await admin.RequestsAsync()));
        Assert.Equal(TeamStates.Approved, await engineer.StateAsync());
        var originalMemberId = (await engineer.StatusAsync()).MemberId;
        var op = Op(engineer, opId: "eve-1") with { MemberId = originalMemberId };
        Outbox(engineer).Enqueue(new Draft("d1", engineer.AccountId, op.TargetId, "registration", "{}"), op);
        await admin.RevokeAsync(engineer);

        var blocked = await Engine(engineer).RunAsync();

        Assert.Equal(1, blocked.Blocked);
        Assert.Empty(engineer.Factory.Handler.Published);
        Assert.Equal(1, Outbox(engineer).DraftCount(engineer.AccountId));
        Assert.Equal(1, Outbox(engineer).Counts(engineer.AccountId).Blocked);

        await engineer.JoinAsync();
        await admin.ApproveAsync(Assert.Single(await admin.RequestsAsync()));
        Assert.NotEqual(originalMemberId, (await engineer.StatusAsync()).MemberId);
        var reassigned = await Engine(engineer).RunAsync();
        Assert.Equal(0, reassigned.Published);
        Assert.Equal(1, Outbox(engineer).DraftCount(engineer.AccountId));

        await admin.RevokeAsync(engineer);
        await engineer.JoinAsync();
        await admin.ApproveAsync(Assert.Single(await admin.RequestsAsync()), originalMemberId);
        var resumed = await Engine(engineer).RunAsync();

        Assert.Equal(1, resumed.Published);
        Assert.Equal(0, Outbox(engineer).Counts(engineer.AccountId).Blocked);
    }

    [Fact]
    public async Task Revocation_between_queued_operations_blocks_remaining_work()
    {
        var admin = await ApprovedAdminAsync();
        var engineer = await Computer.StartAsync("Engineer Eve", _share.Path);
        _computers.Add(engineer);
        await engineer.JoinAsync();
        await admin.ApproveAsync(Assert.Single(await admin.RequestsAsync()));
        var member = (await engineer.StatusAsync()).MemberId;
        var scope = Guid.NewGuid().ToString("D");
        foreach (var id in new[] { "first", "second" })
            Outbox(engineer).Enqueue(null, Op(engineer, scope, id) with { MemberId = member });
        Engine(engineer).AfterPublishedAsync = async operation =>
        {
            if (operation.OpId == "first") await admin.RevokeAsync(engineer);
        };

        var result = await Engine(engineer).RunAsync();

        Assert.Equal(1, result.Published);
        Assert.Equal(["first"], engineer.Factory.Handler.Published);
        Assert.Single(Outbox(engineer).List(engineer.AccountId, OutboxStatus.Blocked));
    }

    [Fact]
    public async Task Callers_arriving_during_a_run_share_it()
    {
        var admin = await ApprovedAdminAsync();
        Outbox(admin).Enqueue(null, Op(admin, opId: "op-1"));
        var gate = new TaskCompletionSource();
        admin.Factory.Handler.BeforePublish = () => gate.Task;

        var first = Engine(admin).RunAsync();
        var second = Engine(admin).RunAsync();
        Assert.True(Engine(admin).IsRunning);
        gate.SetResult();
        await Task.WhenAll(first, second);

        Assert.Same(first, second);
        Assert.Equal(1, admin.Factory.Handler.Calls);
    }

    [Fact]
    public async Task An_operation_without_a_handler_stays_queued()
    {
        var admin = await ApprovedAdminAsync();
        var unknown = Op(admin) with { Action = "unknown.action" };
        Outbox(admin).Enqueue(null, unknown);

        var result = await Engine(admin).RunAsync();

        Assert.Equal(0, result.Published);
        Assert.Single(Outbox(admin).List(admin.AccountId, OutboxStatus.Pending));
    }

    [Fact]
    public async Task The_sync_status_endpoint_counts_this_accounts_queue_and_retry_runs_the_engine()
    {
        var admin = await ApprovedAdminAsync();
        Outbox(admin).Enqueue(null, Op(admin, opId: "op-1"));
        Outbox(admin).Enqueue(null, Op(admin, opId: "op-2"));
        var options = new JsonSerializerOptions(JsonSerializerDefaults.Web);

        var before = await (await admin.Browser.GetAsync("/api/sync")).Content.ReadFromJsonAsync<SyncStatusResponse>(options);
        var after = await (await admin.Browser.PostAsync("/api/sync/retry")).Content.ReadFromJsonAsync<SyncStatusResponse>(options);

        Assert.Equal(2, before!.Pending);
        Assert.Equal(0, after!.Pending);
        Assert.NotNull(after.LastSuccessAt);
    }
}
