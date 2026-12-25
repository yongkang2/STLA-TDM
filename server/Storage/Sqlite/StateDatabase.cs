using Microsoft.Data.Sqlite;

namespace StlaTdm.Api.Storage.Sqlite;

public sealed class StateDatabase
{
    private readonly string _connectionString;

    private StateDatabase(string connectionString) => _connectionString = connectionString;

    public static StateDatabase Open(DataPaths paths, IReadOnlyList<Migration> migrations)
    {
        var connectionString = new SqliteConnectionStringBuilder
        {
            DataSource = paths.StateDatabase,
            ForeignKeys = true,
            Pooling = false,
        }.ToString();

        new Migrator(migrations).Migrate(connectionString, paths.Backups);

        var database = new StateDatabase(connectionString);
        using var connection = database.OpenConnection();
        using var wal = connection.CreateCommand();
        wal.CommandText = "PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;";
        wal.ExecuteNonQuery();
        return database;
    }

    public SqliteConnection OpenConnection()
    {
        var connection = new SqliteConnection(_connectionString);
        connection.Open();
        using var busy = connection.CreateCommand();
        busy.CommandText = "PRAGMA busy_timeout = 5000;";
        busy.ExecuteNonQuery();
        return connection;
    }

    public string? GetMeta(string key)
    {
        using var connection = OpenConnection();
        using var command = connection.CreateCommand();
        command.CommandText = "SELECT value FROM meta WHERE key = $key";
        command.Parameters.AddWithValue("$key", key);
        return command.ExecuteScalar() as string;
    }

    public void SetMeta(string key, string value)
    {
        using var connection = OpenConnection();
        using var command = connection.CreateCommand();
        command.CommandText = "INSERT INTO meta (key, value) VALUES ($key, $value) ON CONFLICT(key) DO UPDATE SET value = excluded.value";
        command.Parameters.AddWithValue("$key", key);
        command.Parameters.AddWithValue("$value", value);
        command.ExecuteNonQuery();
    }
}
