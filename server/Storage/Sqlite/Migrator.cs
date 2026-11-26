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

    // 仅在本机结构需要升级且库内已有数据时备份；备份校验通过才替换上一份。
    public void Migrate(string connectionString, string backupDirectory)
    {
        var latest = migrations.Max(m => m.Version);
        using var connection = new SqliteConnection(connectionString);
        connection.Open();

        var current = Scalar<long>(connection, "PRAGMA user_version");
        if (current > latest)
        {
            throw new StorageStartupException(
                "database-too-new",
                $"本机数据库版本 {current} 高于本程序支持的 {latest}。请使用更新的 STLA-TDM 版本打开，未做任何改动。");
        }
        if (current == latest)
        {
            return;
        }

        if (current > 0)
        {
            Backup(connection, current, backupDirectory);
        }

        foreach (var migration in migrations.Where(m => m.Version > current).OrderBy(m => m.Version))
        {
            using var transaction = connection.BeginTransaction();
            using var command = connection.CreateCommand();
            command.Transaction = transaction;
            command.CommandText = migration.Sql + $"\nPRAGMA user_version = {migration.Version};";
            command.ExecuteNonQuery();
            transaction.Commit();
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
                throw new StorageStartupException("backup-failed", "迁移前备份校验未通过，已停止升级并保留原库。");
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
