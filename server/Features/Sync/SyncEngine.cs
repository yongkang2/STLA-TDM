using StlaTdm.Api.Features.Identity;
using StlaTdm.Api.Features.Team;
using StlaTdm.Api.Features.Workspace;
using StlaTdm.Api.Storage;
using StlaTdm.Api.Storage.SharedFolder;
using StlaTdm.Api.Storage.Sqlite;

namespace StlaTdm.Api.Features.Sync;

public sealed record SyncRunResult(int Published, int Conflicts, int Blocked, int Pending, bool Offline, bool LockBusy);

// Publishes queued operations. Operations of one scope go out in the order they were saved; scopes are
// independent. Only one run happens at a time, and callers that arrive meanwhile share its result.
public sealed class SyncEngine(
    OutboxStore outbox, WorkspaceStore workspace, TeamService team, AccountStore accounts,
    IEnumerable<IOperationHandler> handlers, StateDatabase database, TimeProvider time, ILogger<SyncEngine> logger)
{
    // Test seam: runs after an operation reached the shared drive and before it is marked published.
    public Func<OutboxOperation, Task>? AfterPublishedAsync { get; set; }

    public const string LastSuccessKey = "sync_last_success";

    private readonly Dictionary<string, IOperationHandler> _handlers = handlers.ToDictionary(h => h.Action);
    private readonly object _gate = new();
    private Task<SyncRunResult>? _running;

    public bool IsRunning
    {
        get
        {
            lock (_gate)
            {
                return _running is { IsCompleted: false };
            }
        }
    }

    public Task<SyncRunResult> RunAsync(CancellationToken cancellationToken = default, bool retryRecycledProjects = false)
    {
        lock (_gate)
        {
            if (_running is { IsCompleted: false } active)
                return retryRecycledProjects ? RetryAfterAsync(active, cancellationToken) : active;
            return _running = RunCoreAsync(cancellationToken, retryRecycledProjects);
        }
    }

    private async Task<SyncRunResult> RetryAfterAsync(Task<SyncRunResult> active, CancellationToken cancellationToken)
    {
        await active.WaitAsync(cancellationToken);
        return await RunAsync(cancellationToken, retryRecycledProjects: true);
    }

    public DateTimeOffset? LastSuccessAt()
    {
        using var connection = database.OpenConnection();
        using var command = connection.CreateCommand();
        command.CommandText = "SELECT value FROM meta WHERE key = $key";
        command.Parameters.AddWithValue("$key", LastSuccessKey);
        return command.ExecuteScalar() is string text ? DateTimeOffset.Parse(text) : null;
    }

    private async Task<SyncRunResult> RunCoreAsync(CancellationToken cancellationToken, bool retryRecycledProjects)
    {
        int published = 0, conflicts = 0, blocked = 0;
        var offline = false;
        var lockBusy = false;

        outbox.RetryLegacyCategoryConflicts();
        var queued = outbox.List(null, OutboxStatus.Pending, OutboxStatus.Blocked);
        if (queued.Count == 0)
        {
            return new SyncRunResult(0, 0, 0, 0, false, false);
        }
        if (workspace.Get() is not { } config)
        {
            return new SyncRunResult(0, 0, 0, queued.Count, true, false);
        }

        foreach (var byAccount in queued.GroupBy(o => o.AccountId))
        {
            var account = accounts.FindById(byAccount.Key);
            if (account is null)
            {
                continue;
            }

            var status = await team.GetStatusAsync(account);
            if (status.State == TeamStates.Unreachable || status.Offline)
            {
                offline = true;
                continue;
            }
            if (!status.IsApproved)
            {
                // Drafts and queued operations stay on this computer; they are just not published.
                foreach (var operation in byAccount.Where(o => o.Status == OutboxStatus.Pending))
                {
                    outbox.SetStatus(operation.OpId, OutboxStatus.Blocked, ErrorCodes.DeviceNotApproved);
                    blocked++;
                }
                continue;
            }

            foreach (var operation in byAccount.Where(o => o.Status == OutboxStatus.Blocked && o.LastErrorCode != ErrorCodes.ProjectRecycled))
            {
                outbox.SetStatus(operation.OpId, OutboxStatus.Pending);
            }

            var runnable = outbox.List(byAccount.Key, OutboxStatus.Pending, OutboxStatus.Blocked);
            foreach (var scope in runnable.GroupBy(o => o.Scope))
            {
                if (!retryRecycledProjects && scope.Any(o => o.Status == OutboxStatus.Blocked)) continue;
                foreach (var operation in scope)
                {
                    cancellationToken.ThrowIfCancellationRequested();
                    using var claim = await outbox.ClaimAsync(operation.OpId, cancellationToken);
                    if (claim is null) continue;
                    var claimed = claim.Operation;
                    status = await team.GetStatusAsync(account);
                    if (status.State == TeamStates.Unreachable || status.Offline)
                    {
                        offline = true;
                        break;
                    }
                    if (!status.IsApproved)
                    {
                        outbox.SetStatus(claimed.OpId, OutboxStatus.Blocked, ErrorCodes.DeviceNotApproved);
                        blocked++;
                        continue;
                    }
                    if (claimed.MemberId is not null && claimed.MemberId != status.MemberId)
                    {
                        // An old draft keeps its original attribution if this account is approved as a different member.
                        outbox.SetStatus(claimed.OpId, OutboxStatus.Blocked, ErrorCodes.DeviceNotApproved);
                        blocked++;
                        continue;
                    }
                    var outcome = await PublishOneAsync(claimed, config.SharedPath, cancellationToken);
                    if (outcome is PublishOutcome.Published published1)
                    {
                        if (AfterPublishedAsync is { } hook) await hook(claimed);
                        outbox.MarkPublished(claimed.OpId, published1.Receipt.Seq);
                        published++;
                    }
                    else if (outcome is PublishOutcome.Conflict conflict)
                    {
                        if (conflict.Code == ErrorCodes.ProjectRecycled)
                        {
                            outbox.SetStatus(claimed.OpId, OutboxStatus.Blocked, conflict.Code);
                            blocked++;
                            continue;
                        }
                        outbox.MarkConflict(claimed.OpId, conflict.Code);
                        conflicts++;
                    }
                    else if (outcome is PublishOutcome.Retry retry)
                    {
                        outbox.RecordAttempt(claimed.OpId, claimed.Status == OutboxStatus.Blocked ? claimed.LastErrorCode : retry.Code);
                        lockBusy |= retry.LockBusy;
                        offline |= !retry.LockBusy;
                        // Later operations of this scope wait, so they are published in the order they were saved.
                        break;
                    }
                }
            }
        }

        if (published > 0)
        {
            SetLastSuccess();
        }
        var pending = outbox.List(null, OutboxStatus.Pending, OutboxStatus.Blocked).Count;
        return new SyncRunResult(published, conflicts, blocked, pending, offline, lockBusy);
    }

    private async Task<PublishOutcome> PublishOneAsync(OutboxOperation operation, string sharedPath, CancellationToken cancellationToken)
    {
        if (!_handlers.TryGetValue(operation.Action, out var handler))
        {
            logger.LogWarning("No handler for action {Action}; operation {OpId} stays queued.", operation.Action, operation.OpId);
            return new PublishOutcome.Retry("no-handler");
        }
        try
        {
            return await handler.PublishAsync(operation, sharedPath, cancellationToken);
        }
        catch (CommitLockBusyException)
        {
            return new PublishOutcome.Retry(ErrorCodes.LockBusy, LockBusy: true);
        }
        catch (CommitConflictException e)
        {
            return new PublishOutcome.Conflict(e.Code);
        }
        catch (SharedFolderException e)
        {
            logger.LogWarning("Publishing {OpId} stopped at stage publish: {Code}", operation.OpId, e.Code);
            return new PublishOutcome.Retry(e.Code);
        }
    }

    private void SetLastSuccess()
    {
        using var connection = database.OpenConnection();
        using var command = connection.CreateCommand();
        command.CommandText = "INSERT INTO meta (key, value) VALUES ($key, $value) ON CONFLICT(key) DO UPDATE SET value = excluded.value";
        command.Parameters.AddWithValue("$key", LastSuccessKey);
        command.Parameters.AddWithValue("$value", time.GetUtcNow().ToString("O"));
        command.ExecuteNonQuery();
    }
}
