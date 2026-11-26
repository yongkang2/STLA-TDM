using StlaTdm.Api.Storage.Sqlite;

namespace StlaTdm.Api.Features.Workspace;

public sealed record WorkspaceConfig(string SharedPath, string ConfiguredBy, DateTimeOffset ConfiguredAt);

public sealed class WorkspaceStore(StateDatabase database, TimeProvider time)
{
    public WorkspaceConfig? Get()
    {
        using var connection = database.OpenConnection();
        using var command = connection.CreateCommand();
        command.CommandText = "SELECT shared_path, configured_by, configured_at FROM workspace WHERE id = 1";
        using var reader = command.ExecuteReader();
        return reader.Read()
            ? new WorkspaceConfig(reader.GetString(0), reader.GetString(1), DateTimeOffset.Parse(reader.GetString(2)))
            : null;
    }

    public void Save(string sharedPath, string accountId)
    {
        using var connection = database.OpenConnection();
        using var command = connection.CreateCommand();
        command.CommandText = """
            INSERT INTO workspace (id, shared_path, configured_by, configured_at) VALUES (1, $path, $by, $at)
            ON CONFLICT(id) DO UPDATE SET shared_path = excluded.shared_path,
                configured_by = excluded.configured_by, configured_at = excluded.configured_at
            """;
        command.Parameters.AddWithValue("$path", sharedPath);
        command.Parameters.AddWithValue("$by", accountId);
        command.Parameters.AddWithValue("$at", time.GetUtcNow().ToString("O"));
        command.ExecuteNonQuery();
    }
}
