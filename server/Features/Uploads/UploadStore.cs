using Microsoft.Data.Sqlite;
using StlaTdm.Api.Features.Sync;
using StlaTdm.Api.Storage.Sqlite;

namespace StlaTdm.Api.Features.Uploads;

public sealed record UploadSession(
    string ItemId, string AccountId, string ProjectId, string ParentKind, string ParentId, string RootName, string Kind, string? Comment,
    string State, string? ErrorCode, DateTimeOffset CreatedAt);

public sealed record StagedEntry(string RelPath, string EntryKind, long Size, string? Sha256);

// Local bookkeeping for uploads in progress; the files themselves are streamed straight to the shared drive.
public sealed class UploadStore(StateDatabase database, TimeProvider time)
{
    private string Now() => time.GetUtcNow().ToString("O");

    public void Create(UploadSession s, List<SourceEntry>? source)
    {
        using var connection = database.OpenConnection();
        using var command = connection.CreateCommand();
        command.CommandText = """
            INSERT INTO upload_session (item_id, account_id, project_id, parent_kind, parent_id, root_name, kind, comment, state, created_at, updated_at, source_json)
            VALUES ($id, $account, $project, $parentKind, $parent, $root, $kind, $comment, 'staging', $at, $at, $source)
            """;
        command.Parameters.AddWithValue("$source", source is null ? DBNull.Value : System.Text.Json.JsonSerializer.Serialize(source));
        command.Parameters.AddWithValue("$id", s.ItemId);
        command.Parameters.AddWithValue("$account", s.AccountId);
        command.Parameters.AddWithValue("$project", s.ProjectId);
        command.Parameters.AddWithValue("$parentKind", s.ParentKind);
        command.Parameters.AddWithValue("$parent", s.ParentId);
        command.Parameters.AddWithValue("$root", s.RootName);
        command.Parameters.AddWithValue("$kind", s.Kind);
        command.Parameters.AddWithValue("$comment", (object?)s.Comment ?? DBNull.Value);
        command.Parameters.AddWithValue("$at", Now());
        command.ExecuteNonQuery();
    }

    // Load the full selection only at begin/complete, never once per streamed file.
    public List<SourceEntry>? Source(string itemId)
    {
        using var connection = database.OpenConnection();
        using var command = connection.CreateCommand();
        command.CommandText = "SELECT source_json FROM upload_session WHERE item_id = $id";
        command.Parameters.AddWithValue("$id", itemId);
        return command.ExecuteScalar() is string json ? System.Text.Json.JsonSerializer.Deserialize<List<SourceEntry>>(json) : null;
    }

    public UploadSession? Get(string itemId)
    {
        using var connection = database.OpenConnection();
        using var command = connection.CreateCommand();
        command.CommandText = Select + " WHERE item_id = $id";
        command.Parameters.AddWithValue("$id", itemId);
        using var reader = command.ExecuteReader();
        return reader.Read() ? Read(reader) : null;
    }

    public List<UploadSession> ForParent(string accountId, string projectId, string parentKind, string parentId)
    {
        using var connection = database.OpenConnection();
        using var command = connection.CreateCommand();
        command.CommandText = Select + " WHERE account_id = $account AND project_id = $project AND parent_kind = $parentKind AND parent_id = $parent AND state <> 'published' ORDER BY created_at";
        command.Parameters.AddWithValue("$account", accountId);
        command.Parameters.AddWithValue("$project", projectId);
        command.Parameters.AddWithValue("$parentKind", parentKind);
        command.Parameters.AddWithValue("$parent", parentId);
        using var reader = command.ExecuteReader();
        var result = new List<UploadSession>();
        while (reader.Read()) result.Add(Read(reader));
        return result;
    }

    public void QueuePublish(OutboxOperation operation)
    {
        using var connection = database.OpenConnection();
        using var transaction = connection.BeginTransaction();
        using var mark = connection.CreateCommand();
        mark.Transaction = transaction;
        mark.CommandText = """
            UPDATE upload_session SET state='ready', error_code=NULL, updated_at=$at
            WHERE item_id=$id AND account_id=$account AND state IN ('staging','failed','ready')
              AND NOT EXISTS (SELECT 1 FROM outbox WHERE op_id=$id)
            """;
        var now = Now();
        mark.Parameters.AddWithValue("$id", operation.OpId);
        mark.Parameters.AddWithValue("$account", operation.AccountId);
        mark.Parameters.AddWithValue("$at", now);
        if (mark.ExecuteNonQuery() == 1) OutboxStore.Insert(transaction, operation, now);
        transaction.Commit();
    }

    public void SetState(string itemId, string state, string? errorCode = null)
    {
        using var connection = database.OpenConnection();
        using var command = connection.CreateCommand();
        var allowed = state switch
        {
            UploadStates.Staging => "state IN ('staging','failed')",
            UploadStates.Failed => "state IN ('staging','failed','ready')",
            UploadStates.Published => "state IN ('ready','failed')",
            _ => throw new ArgumentOutOfRangeException(nameof(state))
        };
        command.CommandText = $"UPDATE upload_session SET state = $state, error_code = $code, updated_at = $at WHERE item_id = $id AND {allowed}";
        command.Parameters.AddWithValue("$id", itemId);
        command.Parameters.AddWithValue("$state", state);
        command.Parameters.AddWithValue("$code", (object?)errorCode ?? DBNull.Value);
        command.Parameters.AddWithValue("$at", Now());
        command.ExecuteNonQuery();
    }

    public void UpsertEntry(string itemId, StagedEntry e)
    {
        using var connection = database.OpenConnection();
        using var command = connection.CreateCommand();
        command.CommandText = """
            INSERT INTO upload_entry (item_id, rel_path, entry_kind, size, sha256) VALUES ($id, $path, $kind, $size, $sha)
            ON CONFLICT(item_id, rel_path) DO UPDATE SET entry_kind = excluded.entry_kind, size = excluded.size, sha256 = excluded.sha256
            """;
        command.Parameters.AddWithValue("$id", itemId);
        command.Parameters.AddWithValue("$path", e.RelPath);
        command.Parameters.AddWithValue("$kind", e.EntryKind);
        command.Parameters.AddWithValue("$size", e.Size);
        command.Parameters.AddWithValue("$sha", (object?)e.Sha256 ?? DBNull.Value);
        command.ExecuteNonQuery();
    }

    public List<StagedEntry> Entries(string itemId)
    {
        using var connection = database.OpenConnection();
        using var command = connection.CreateCommand();
        command.CommandText = "SELECT rel_path, entry_kind, size, sha256 FROM upload_entry WHERE item_id = $id ORDER BY rel_path";
        command.Parameters.AddWithValue("$id", itemId);
        using var reader = command.ExecuteReader();
        var result = new List<StagedEntry>();
        while (reader.Read())
        {
            result.Add(new StagedEntry(reader.GetString(0), reader.GetString(1), reader.GetInt64(2), reader.IsDBNull(3) ? null : reader.GetString(3)));
        }
        return result;
    }

    private const string Select =
        "SELECT item_id, account_id, project_id, parent_kind, parent_id, root_name, kind, comment, state, error_code, created_at FROM upload_session";

    private static UploadSession Read(SqliteDataReader r) => new(
        r.GetString(0), r.GetString(1), r.GetString(2), r.GetString(3), r.GetString(4), r.GetString(5), r.GetString(6),
        r.IsDBNull(7) ? null : r.GetString(7), r.GetString(8), r.IsDBNull(9) ? null : r.GetString(9), DateTimeOffset.Parse(r.GetString(10)));
}
