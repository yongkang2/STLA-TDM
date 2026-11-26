using System.Reflection;
using Microsoft.Data.Sqlite;

namespace StlaTdm.Api.Storage.Sqlite;

public sealed record Migration(int Version, string Sql)
{
    public static IReadOnlyList<Migration> LoadEmbedded()
    {
        const string marker = ".Migrations.";
        var assembly = typeof(Migration).Assembly;
        return assembly.GetManifestResourceNames()
            .Where(name => name.EndsWith(".sql", StringComparison.Ordinal) && name.Contains(marker, StringComparison.Ordinal))
            .Select(name =>
            {
                var file = name[(name.IndexOf(marker, StringComparison.Ordinal) + marker.Length)..];
                using var reader = new StreamReader(assembly.GetManifestResourceStream(name)!);
                return new Migration(int.Parse(file[..file.IndexOf('_')]), reader.ReadToEnd());
            })
            .OrderBy(m => m.Version)
            .ToList();
    }
}

public sealed class Migrator(IReadOnlyList<Migration> migrations)
{
    public const string BackupFileName = "state.pre-migrate.sqlite";

    // Back up only when the local schema needs an upgrade and the database already holds data; the previous backup is replaced only after the new one verifies.
    public void Migrate(string connectionString, string backupDirectory)
    {
        var latest = migrations.Max(m => m.Version);
        using var connection = new SqliteConnection(connectionString);
        long current;
        try
        {
            connection.Open();
            current = Scalar<long>(connection, "PRAGMA user_version");
        }
        catch (SqliteException e)
        {
            throw new StorageStartupException("database-unreadable", $"The local database cannot be read ({e.Message}). Nothing was changed; restore the copy taken before the last upgrade, or the original profile.", e);
        }
        if (current > latest)
        {
            throw new StorageStartupException(
                "database-too-new",
                $"The local database version {current} is newer than the {latest} this program supports. Open it with a newer STLA-TDM version; nothing was changed.");
        }
        if (current == latest)
        {
            return;
        }

        if (current > 0)
        {
            try
            {
                Backup(connection, current, backupDirectory);
            }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException or SqliteException)
            {
                // For example no space left on the disk: nothing was changed, and the upgrade does not go on without a verified copy.
                throw new StorageStartupException("backup-failed", $"The pre-migration backup could not be written ({e.Message}). The upgrade was stopped and the original database kept.");
            }
        }

        var reached = current;
        foreach (var migration in migrations.Where(m => m.Version > current).OrderBy(m => m.Version))
        {
            try
            {
                using var transaction = connection.BeginTransaction();
                using var command = connection.CreateCommand();
                command.Transaction = transaction;
                command.CommandText = migration.Sql + $"\nPRAGMA user_version = {migration.Version};";
                command.ExecuteNonQuery();
                transaction.Commit();
                reached = migration.Version;
            }
            catch (Exception e) when (e is SqliteException or IOException)
            {
                // The step ran in one transaction, so the database is exactly at the previous version; the backup is the safety net.
                throw new StorageStartupException("migration-failed", $"Upgrading the local database to version {migration.Version} failed ({e.Message}). The database stays at version {reached}; a verified backup was taken before the upgrade.", e);
            }
        }
    }

    private static void Backup(SqliteConnection source, long version, string backupDirectory)
    {
        Directory.CreateDirectory(backupDirectory);
        var temp = Path.Combine(backupDirectory, BackupFileName + ".tmp");
        File.Delete(temp);

        var backupConnectionString = new SqliteConnectionStringBuilder { DataSource = temp, Pooling = false }.ToString();
        using (var destination = new SqliteConnection(backupConnectionString))
        {
            destination.Open();
            source.BackupDatabase(destination);
        }

        using (var verify = new SqliteConnection(backupConnectionString))
        {
            verify.Open();
            var integrity = Scalar<string>(verify, "PRAGMA integrity_check");
            var backedUpVersion = Scalar<long>(verify, "PRAGMA user_version");
            if (integrity != "ok" || backedUpVersion != version)
            {
                throw new StorageStartupException("backup-failed", "The pre-migration backup failed verification. The upgrade was stopped and the original database kept.");
            }
        }

        File.Move(temp, Path.Combine(backupDirectory, BackupFileName), overwrite: true);
    }

    private static T Scalar<T>(SqliteConnection connection, string sql)
    {
        using var command = connection.CreateCommand();
        command.CommandText = sql;
        return (T)Convert.ChangeType(command.ExecuteScalar()!, typeof(T));
    }
}
