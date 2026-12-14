using System.Collections.Concurrent;
using Microsoft.Data.Sqlite;
using StlaTdm.Api.Features.Experiments;
using StlaTdm.Api.Storage.Sqlite;

namespace StlaTdm.Api.Features.Sync;

public static class OutboxStatus
{
    public const string Pending = "pending";
    public const string Blocked = "blocked";
    public const string Conflict = "conflict";
    public const string Published = "published";
}

public sealed record Draft(string Id, string AccountId, string TargetId, string Kind, string Payload);

public sealed record OutboxOperation(
    string OpId, string AccountId, string? MemberId, string Scope, string Action, string TargetId,
    long BaseVersion, string Payload, string Status, int Attempts, string? LastErrorCode, long? ReceiptSeq,
    DateTimeOffset CreatedAt);

public sealed record SyncCounts(int Pending, int Blocked, int Conflict, int RecycledProjectBlocked);

public sealed class OutboxClaim(OutboxOperation operation, SemaphoreSlim gate) : IDisposable
{
    private SemaphoreSlim? _gate = gate;

    public OutboxOperation Operation { get; } = operation;

    public void Dispose() => Interlocked.Exchange(ref _gate, null)?.Release();
}

// Local, durable queue of changes waiting to be published to the shared drive.
public sealed class OutboxStore(StateDatabase database, TimeProvider time)
{
    private string Now() => time.GetUtcNow().ToString("O");

    // The editable draft and the operation to publish are saved in one local transaction, so a saved
    // registration can never exist without its pending operation (or the other way round).
    public void Enqueue(Draft? draft, OutboxOperation operation)
    {
        using var connection = database.OpenConnection();
        using var transaction = connection.BeginTransaction();
        if (draft is not null)
        {
            using var command = connection.CreateCommand();
            command.Transaction = transaction;
            command.CommandText = """
                INSERT INTO draft (id, account_id, target_id, kind, payload, updated_at)
                VALUES ($id, $account, $target, $kind, $payload, $at)
                ON CONFLICT(account_id, target_id) DO UPDATE SET kind = excluded.kind, payload = excluded.payload, updated_at = excluded.updated_at
                """;
            command.Parameters.AddWithValue("$id", draft.Id);
            command.Parameters.AddWithValue("$account", draft.AccountId);
            command.Parameters.AddWithValue("$target", draft.TargetId);
            command.Parameters.AddWithValue("$kind", draft.Kind);
            command.Parameters.AddWithValue("$payload", draft.Payload);
            command.Parameters.AddWithValue("$at", Now());
            command.ExecuteNonQuery();
        }

        Insert(transaction, operation, Now());
        transaction.Commit();
    }

    internal static void Insert(SqliteTransaction transaction, OutboxOperation operation, string now)
    {
        using var insert = transaction.Connection!.CreateCommand();
        insert.Transaction = transaction;
        insert.CommandText = """
            INSERT INTO outbox (op_id, account_id, member_id, scope, action, target_id, base_version, payload, status, created_at, updated_at)
            VALUES ($op, $account, $member, $scope, $action, $target, $base, $payload, 'pending', $at, $at)
            """;
        insert.Parameters.AddWithValue("$op", operation.OpId);
        insert.Parameters.AddWithValue("$account", operation.AccountId);
        insert.Parameters.AddWithValue("$member", (object?)operation.MemberId ?? DBNull.Value);
        insert.Parameters.AddWithValue("$scope", operation.Scope);
        insert.Parameters.AddWithValue("$action", operation.Action);
        insert.Parameters.AddWithValue("$target", operation.TargetId);
        insert.Parameters.AddWithValue("$base", operation.BaseVersion);
        insert.Parameters.AddWithValue("$payload", operation.Payload);
        insert.Parameters.AddWithValue("$at", now);
        insert.ExecuteNonQuery();
    }

    // Replaces the payload of an operation that is still waiting (and of the draft that mirrors it) in one transaction,
    // keeping the operation ID so the correction is still published once. Returns false when the operation is already published.
    public bool Revise(string accountId, string opId, string targetId, string payload)
    {
        // An operation the engine is publishing right now keeps its payload; once the claim is released the row is
        // published and this returns false, so the caller queues the correction as a normal edit instead.
        var gate = GateFor(opId);
        if (!gate.Wait(ClaimWait)) return false;
        try
        {
            return ReviseClaimed(accountId, opId, targetId, payload);
        }
        finally
        {
            gate.Release();
        }
    }

    private static readonly TimeSpan ClaimWait = TimeSpan.FromSeconds(30);
    private readonly ConcurrentDictionary<string, SemaphoreSlim> _gates = new();

    private SemaphoreSlim GateFor(string opId) => _gates.GetOrAdd(opId, _ => new SemaphoreSlim(1, 1));

    // Held by the sync engine for the whole publish of one operation. Returns null when the operation is no longer waiting.
    // The operation is read after the claim, so it carries any correction made before the claim was taken.
    public async Task<OutboxClaim?> ClaimAsync(string opId, CancellationToken cancellationToken = default)
    {
        var gate = GateFor(opId);
        await gate.WaitAsync(cancellationToken);
        try
        {
            var current = Find(opId);
            if (current?.Status is OutboxStatus.Pending or OutboxStatus.Blocked)
                return new OutboxClaim(current, gate);
        }
        catch
        {
            gate.Release();
            throw;
        }
        gate.Release();
        _gates.TryRemove(opId, out _);
        return null;
    }

    private bool ReviseClaimed(string accountId, string opId, string targetId, string payload)
    {
        using var connection = database.OpenConnection();
        using var transaction = connection.BeginTransaction();
        using var update = connection.CreateCommand();
        update.Transaction = transaction;
        update.CommandText = """
            UPDATE outbox SET payload = $payload, status = 'pending', last_error_code = NULL, updated_at = $at
            WHERE op_id = $op AND account_id = $account AND status IN ('pending', 'blocked', 'conflict')
            """;
        update.Parameters.AddWithValue("$payload", payload);
        update.Parameters.AddWithValue("$at", Now());
        update.Parameters.AddWithValue("$op", opId);
        update.Parameters.AddWithValue("$account", accountId);
        if (update.ExecuteNonQuery() == 0) return false;

        using var draft = connection.CreateCommand();
        draft.Transaction = transaction;
        draft.CommandText = "UPDATE draft SET payload = $payload, updated_at = $at WHERE account_id = $account AND target_id = $target";
        draft.Parameters.AddWithValue("$payload", payload);
        draft.Parameters.AddWithValue("$at", Now());
        draft.Parameters.AddWithValue("$account", accountId);
        draft.Parameters.AddWithValue("$target", targetId);
        draft.ExecuteNonQuery();
        transaction.Commit();
        return true;
    }

    public List<OutboxOperation> List(string? accountId = null, params string[] statuses) =>
        Query(accountId, null, statuses);

    internal OutboxOperation? Find(string opId) => Query(null, opId, []).SingleOrDefault();

    private List<OutboxOperation> Query(string? accountId, string? opId, string[] statuses)
    {
        using var connection = database.OpenConnection();
        using var command = connection.CreateCommand();
        var filters = new List<string>();
        if (opId is not null)
        {
            filters.Add("op_id = $op");
            command.Parameters.AddWithValue("$op", opId);
        }
        if (accountId is not null)
        {
            filters.Add("account_id = $account");
            command.Parameters.AddWithValue("$account", accountId);
        }
        if (statuses.Length > 0)
        {
            filters.Add("status IN (" + string.Join(",", statuses.Select((s, i) =>
            {
                command.Parameters.AddWithValue($"$s{i}", s);
                return $"$s{i}";
            })) + ")");
        }
        command.CommandText = "SELECT op_id, account_id, member_id, scope, action, target_id, base_version, payload, status, attempts, last_error_code, receipt_seq, created_at FROM outbox"
            + (filters.Count > 0 ? " WHERE " + string.Join(" AND ", filters) : "")
            + " ORDER BY created_at, rowid";
        using var reader = command.ExecuteReader();
        var result = new List<OutboxOperation>();
        while (reader.Read())
        {
            result.Add(new OutboxOperation(
                reader.GetString(0), reader.GetString(1), reader.IsDBNull(2) ? null : reader.GetString(2), reader.GetString(3),
                reader.GetString(4), reader.GetString(5), reader.GetInt64(6), reader.GetString(7), reader.GetString(8),
                reader.GetInt32(9), reader.IsDBNull(10) ? null : reader.GetString(10), reader.IsDBNull(11) ? null : reader.GetInt64(11),
                DateTimeOffset.Parse(reader.GetString(12))));
        }
        return result;
    }

    public SyncCounts Counts(string accountId)
    {
        using var connection = database.OpenConnection();
        using var command = connection.CreateCommand();
        command.CommandText = """
            SELECT status, COUNT(*), SUM(CASE WHEN last_error_code = $recycled THEN 1 ELSE 0 END)
            FROM outbox WHERE account_id = $account GROUP BY status
            """;
        command.Parameters.AddWithValue("$account", accountId);
        command.Parameters.AddWithValue("$recycled", ErrorCodes.ProjectRecycled);
        using var reader = command.ExecuteReader();
        int pending = 0, blocked = 0, conflict = 0, recycledProjectBlocked = 0;
        while (reader.Read())
        {
            var count = reader.GetInt32(1);
            switch (reader.GetString(0))
            {
                case OutboxStatus.Pending: pending = count; break;
                case OutboxStatus.Blocked:
                    blocked = count;
                    recycledProjectBlocked = reader.GetInt32(2);
                    break;
                case OutboxStatus.Conflict: conflict = count; break;
            }
        }
        return new SyncCounts(pending, blocked, conflict, recycledProjectBlocked);
    }

    public void MarkPublished(string opId, long receiptSeq) =>
        Update(opId, "status = 'published', receipt_seq = $seq, last_error_code = NULL", ("$seq", receiptSeq));

    public void MarkConflict(string opId, string code) =>
        Update(opId, "status = 'conflict', last_error_code = $code", ("$code", code));

    internal void RetryLegacyCategoryConflicts()
    {
        using var connection = database.OpenConnection();
        using var command = connection.CreateCommand();
        command.CommandText = """
            UPDATE outbox SET status = 'pending', last_error_code = NULL, updated_at = $at
            WHERE status = 'conflict' AND action = $action AND last_error_code = $code
              AND json_type(payload, '$.testId') IS NULL
            """;
        command.Parameters.AddWithValue("$at", Now());
        command.Parameters.AddWithValue("$action", ExperimentActions.Create);
        command.Parameters.AddWithValue("$code", ErrorCodes.CategoryNotLeaf);
        command.ExecuteNonQuery();
    }

    public void RecordAttempt(string opId, string? code) =>
        Update(opId, "attempts = attempts + 1, last_error_code = $code", ("$code", code));

    public void SetStatus(string opId, string status, string? code = null)
    {
        if (status is not (OutboxStatus.Blocked or OutboxStatus.Pending))
            throw new ArgumentOutOfRangeException(nameof(status));
        Update(opId, "status = $status, last_error_code = $code", ("$status", status), ("$code", code));
    }

    private void Update(string opId, string assignments, params (string Name, object? Value)[] values)
    {
        using var connection = database.OpenConnection();
        using var command = connection.CreateCommand();
        command.CommandText = $"UPDATE outbox SET {assignments}, updated_at = $at WHERE op_id = $op AND status IN ('pending', 'blocked')";
        command.Parameters.AddWithValue("$op", opId);
        command.Parameters.AddWithValue("$at", Now());
        foreach (var (name, value) in values)
        {
            command.Parameters.AddWithValue(name, value ?? DBNull.Value);
        }
        command.ExecuteNonQuery();
    }

    public int DraftCount(string accountId)
    {
        using var connection = database.OpenConnection();
        using var command = connection.CreateCommand();
        command.CommandText = "SELECT COUNT(*) FROM draft WHERE account_id = $account";
        command.Parameters.AddWithValue("$account", accountId);
        return Convert.ToInt32(command.ExecuteScalar());
    }
}
