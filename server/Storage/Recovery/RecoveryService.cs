using Microsoft.Data.Sqlite;
using StlaTdm.Api.Storage.Sqlite;
using System.Security.Cryptography;
using System.Text.Json;

namespace StlaTdm.Api.Storage.Recovery;

public sealed class RecoveryException(string code, string message) : Exception(message)
{
    public string Code { get; } = code;
}

public sealed record CandidateDirectory(
    string Path, bool Bound, bool Requested, string? Product, string? WindowsSid, string? ProfileId, long? SchemaVersion,
    List<string> Accounts, DateTimeOffset LastWrite, bool UsableHere, string? Problem);

public sealed record BackupInfo(string Directory, string Path, long? SchemaVersion, long Bytes, DateTimeOffset Modified, bool Valid);

public sealed record RecoveryInfo(
    string Code, string Message, string ProfileDir, string? BoundDataDir, string? RequestedDataDir, string WindowsSid, long LatestSchema,
    List<CandidateDirectory> Candidates, List<BackupInfo> Backups);

public sealed record RecoveryResult(string Message, string DataDir);

// What a person can do when the program cannot open its local data: look at what is there, pick a directory that belongs to
// this Windows user, put back the copy taken before an upgrade, copy the data to a new location, or start as a new device.
// Every step keeps what it replaces next to it, never writes to a database it only looks at, and leaves the program stopped
// so that the next start goes through the normal checks again.
public sealed class RecoveryService(StorageOptions options, string profileDir, StorageStartupException error, IReadOnlyList<Migration> migrations, TimeProvider time)
{
    private string ProfileFilePath => Path.Combine(profileDir, "profile.json");
    private string Sid => options.WindowsSid ?? StorageContext.CurrentWindowsSid();
    private long Latest => migrations.Max(m => m.Version);

    public StorageStartupException Error => error;

    public RecoveryInfo Describe()
    {
        var bound = TryProfile()?.DataDir;
        var requested = options.DataDir is null ? null : TryValidate(options.DataDir);
        var candidates = FindCandidates(bound, requested);
        var backups = candidates.Where(c => c.Bound || c.Requested || candidates.Count == 1).SelectMany(c => BackupsOf(c.Path)).ToList();
        return new RecoveryInfo(error.Code, error.Message, profileDir, bound, requested, Sid, Latest, candidates, backups);
    }

    private ProfileFile? TryProfile()
    {
        try
        {
            return ProfileStore.Read(ProfileFilePath);
        }
        catch (StorageStartupException)
        {
            return null;
        }
    }

    private static string? TryValidate(string path)
    {
        try
        {
            return LocalPathPolicy.Validate(path);
        }
        catch (Exception e) when (e is StorageStartupException or ArgumentException)
        {
            return path;
        }
    }

    // Every directory that holds a state database: those next to the profile file, the bound one, and the requested one.
    public List<CandidateDirectory> FindCandidates(string? bound = null, string? requested = null)
    {
        var paths = new List<string>();
        if (Directory.Exists(profileDir)) paths.AddRange(Directory.GetDirectories(profileDir));
        foreach (var extra in new[] { bound, requested }.OfType<string>())
        {
            if (!paths.Any(p => LocalPathPolicy.SamePath(p, extra))) paths.Add(extra);
        }
        return paths
            .Where(p => File.Exists(Path.Combine(p, "state.sqlite")))
            .Select(p => Inspect(p, bound is not null && LocalPathPolicy.SamePath(p, bound), requested is not null && LocalPathPolicy.SamePath(p, requested)))
            .OrderByDescending(c => c.Bound).ThenByDescending(c => c.LastWrite)
            .ToList();
    }

    private CandidateDirectory Inspect(string path, bool bound, bool requested)
    {
        var file = Path.Combine(path, "state.sqlite");
        var written = new DateTimeOffset(File.GetLastWriteTimeUtc(file), TimeSpan.Zero);
        try
        {
            using var connection = OpenReadOnly(file);
            var schema = Scalar<long>(connection, "PRAGMA user_version");
            string? Meta(string key) => ScalarOrNull(connection, "SELECT value FROM meta WHERE key = $key", ("$key", key));
            var product = Meta("product");
            var sid = Meta("windows_sid");
            var accounts = new List<string>();
            if (Scalar<long>(connection, "SELECT COUNT(*) FROM sqlite_master WHERE name = 'local_account'") > 0)
            {
                using var list = connection.CreateCommand();
                list.CommandText = "SELECT username FROM local_account ORDER BY username";
                using var reader = list.ExecuteReader();
                while (reader.Read()) accounts.Add(reader.GetString(0));
            }
            var problem = product != StorageContext.ProductId ? "other-product"
                : sid != Sid ? "other-windows-user"
                : schema > Latest ? "database-too-new"
                : null;
            return new CandidateDirectory(path, bound, requested, product, sid, Meta("profile_id"), schema, accounts, written, problem is null, problem);
        }
        catch (SqliteException)
        {
            return new CandidateDirectory(path, bound, requested, null, null, null, null, [], written, false, "unreadable");
        }
    }

    private List<BackupInfo> BackupsOf(string dataDir)
    {
        var path = Path.Combine(dataDir, "backups", Migrator.BackupFileName);
        if (!File.Exists(path)) return [];
        var info = new FileInfo(path);
        var (valid, version) = VerifyDatabase(path);
        return [new BackupInfo(dataDir, path, version, info.Length, new DateTimeOffset(info.LastWriteTimeUtc, TimeSpan.Zero), valid)];
    }

    // Binds this profile to another directory that holds this user's data. Neither database is written to.
    public RecoveryResult UseDirectory(string path)
    {
        var full = Path.GetFullPath(path);
        var candidate = FindCandidates(null, full).FirstOrDefault(c => LocalPathPolicy.SamePath(c.Path, full))
            ?? throw new RecoveryException("candidate-missing", "That directory holds no STLA-TDM data.");
        if (!candidate.UsableHere)
        {
            throw new RecoveryException(candidate.Problem ?? "candidate-unusable", "That directory cannot be used here: " + Reason(candidate.Problem));
        }
        var now = time.GetUtcNow();
        ProfileStore.KeepCopy(ProfileFilePath, now);
        ProfileStore.Write(ProfileFilePath, new ProfileFile(StorageContext.ProductId, Sid, candidate.ProfileId!, full));
        return new RecoveryResult("The profile now points to " + full + ". Start STLA-TDM again.", full);
    }

    // Puts back the copy taken before the last upgrade. The database being replaced is kept next to it.
    public RecoveryResult RestoreBackup(string? dataDir = null)
    {
        var directory = dataDir is not null ? Path.GetFullPath(dataDir) : TryProfile()?.DataDir ?? Path.Combine(profileDir, "data");
        var source = Path.Combine(directory, "backups", Migrator.BackupFileName);
        if (!File.Exists(source)) throw new RecoveryException("backup-missing", "There is no backup taken before an upgrade in that directory.");
        var (valid, version) = VerifyDatabase(source);
        if (!valid) throw new RecoveryException("backup-invalid", "The backup failed its integrity check, so it was not used.");
        if (version > Latest) throw new RecoveryException("database-too-new", "The backup was written by a newer STLA-TDM version.");

        var target = Path.Combine(directory, "state.sqlite");
        var stamp = time.GetUtcNow().ToString("yyyyMMddHHmmss");
        var staged = target + ".restore.tmp";
        File.Copy(source, staged, overwrite: true);
        try
        {
            if (File.Exists(target)) File.Move(target, Path.Combine(directory, $"state.failed-{stamp}.sqlite"));
            foreach (var extra in new[] { "-wal", "-shm" })
            {
                if (File.Exists(target + extra)) File.Move(target + extra, Path.Combine(directory, $"state.failed-{stamp}.sqlite{extra}"));
            }
            File.Move(staged, target);
        }
        catch
        {
            File.Delete(staged);
            throw;
        }
        return new RecoveryResult($"The copy taken before the upgrade (database version {version}) was put back. The previous database was kept as state.failed-{stamp}.sqlite. Start STLA-TDM again.", directory);
    }

    // Starts this Windows user over as a new device. The old profile file and data directory are only renamed.
    public RecoveryResult StartNew()
    {
        var now = time.GetUtcNow();
        var stamp = now.ToString("yyyyMMddHHmmss");
        var profile = TryProfile();
        if (File.Exists(ProfileFilePath)) File.Move(ProfileFilePath, $"{ProfileFilePath}.{stamp}.bak");
        var defaultData = Path.Combine(profileDir, "data");
        foreach (var directory in new[] { defaultData }.Concat(profile is not null ? [profile.DataDir] : []).Distinct(StringComparer.OrdinalIgnoreCase))
        {
            if (Directory.Exists(directory) && LocalPathPolicy.SamePath(Path.GetDirectoryName(Path.TrimEndingDirectorySeparator(directory)) ?? "", profileDir))
            {
                Directory.Move(directory, $"{Path.TrimEndingDirectorySeparator(directory)}.{stamp}.old");
            }
        }
        return new RecoveryResult("The old profile and its data were set aside, not deleted. The next start registers this computer as a new device and needs approval again.", defaultData);
    }

    // Copies the state database and the keys to another local directory, checks the copy, and only then points the profile at it.
    public RecoveryResult MigrateCopy(string target)
    {
        var profile = TryProfile() ?? throw new RecoveryException("profile-missing", "There is no profile to migrate.");
        var destination = LocalPathPolicy.Validate(target);
        if (LocalPathPolicy.SamePath(destination, profile.DataDir)) throw new RecoveryException("same-directory", "The target is the current data directory.");
        if (Directory.Exists(destination) && Directory.EnumerateFileSystemEntries(destination).Any())
        {
            throw new RecoveryException("target-not-empty", "The target directory already holds files, so it was left as it is.");
        }
        var sourceDatabase = Path.Combine(profile.DataDir, "state.sqlite");
        if (!File.Exists(sourceDatabase)) throw new RecoveryException("candidate-missing", "The bound data directory holds no state database.");

        Directory.CreateDirectory(destination);
        var copied = new List<string> { "state.sqlite" };
        try
        {
            var targetDatabase = Path.Combine(destination, "state.sqlite");
            using (var source = new SqliteConnection(new SqliteConnectionStringBuilder { DataSource = sourceDatabase, Mode = SqliteOpenMode.ReadOnly, Pooling = false }.ToString()))
            using (var copy = new SqliteConnection(new SqliteConnectionStringBuilder { DataSource = targetDatabase, Pooling = false }.ToString()))
            {
                source.Open();
                copy.Open();
                source.BackupDatabase(copy);
            }
            var keys = Path.Combine(profile.DataDir, "keys");
            if (Directory.Exists(keys))
            {
                foreach (var file in Directory.GetFiles(keys, "*", SearchOption.AllDirectories))
                {
                    var relative = Path.GetRelativePath(profile.DataDir, file);
                    Directory.CreateDirectory(Path.GetDirectoryName(Path.Combine(destination, relative))!);
                    File.Copy(file, Path.Combine(destination, relative));
                    copied.Add(relative);
                }
            }

            var manifest = copied.ToDictionary(f => f.Replace('\\', '/'), f => Sha256(Path.Combine(destination, f)));
            File.WriteAllText(Path.Combine(destination, "migration.manifest.json"),
                JsonSerializer.Serialize(new { profile.ProfileId, copiedFrom = profile.DataDir, files = manifest }, new JsonSerializerOptions { WriteIndented = true }));

            var (valid, _) = VerifyDatabase(targetDatabase);
            string? copiedProfileId;
            using (var check = OpenReadOnly(targetDatabase))
            {
                copiedProfileId = ScalarOrNull(check, "SELECT value FROM meta WHERE key = 'profile_id'");
            }
            if (!valid || copiedProfileId != profile.ProfileId || copied.Any(f => manifest[f.Replace('\\', '/')] != Sha256(Path.Combine(destination, f))))
            {
                throw new RecoveryException("copy-failed", "The copy did not match the original, so the profile was not switched.");
            }
        }
        catch (RecoveryException)
        {
            TryDelete(destination);
            throw;
        }
        catch (Exception e) when (e is SqliteException or IOException or UnauthorizedAccessException)
        {
            // The original is untouched; the half-written target is removed so that it can be tried again.
            TryDelete(destination);
            throw new RecoveryException("copy-failed", "The data could not be copied: " + e.Message);
        }

        ProfileStore.KeepCopy(ProfileFilePath, time.GetUtcNow());
        ProfileStore.Write(ProfileFilePath, profile with { DataDir = destination });
        return new RecoveryResult($"The data was copied to {destination} and checked. The original in {profile.DataDir} was left as it is. Start STLA-TDM again.", destination);
    }

    private static string Reason(string? problem) => problem switch
    {
        "other-windows-user" => "it belongs to another Windows user",
        "other-product" => "it belongs to another product",
        "database-too-new" => "it was written by a newer STLA-TDM version",
        "unreadable" => "its database cannot be read",
        _ => "it did not pass the checks",
    };

    private (bool Valid, long Version) VerifyDatabase(string path)
    {
        try
        {
            using var connection = OpenReadOnly(path);
            return (Scalar<string>(connection, "PRAGMA integrity_check") == "ok", Scalar<long>(connection, "PRAGMA user_version"));
        }
        catch (SqliteException)
        {
            return (false, 0);
        }
    }

    private static SqliteConnection OpenReadOnly(string file)
    {
        var connection = new SqliteConnection(new SqliteConnectionStringBuilder { DataSource = file, Mode = SqliteOpenMode.ReadOnly, Pooling = false }.ToString());
        connection.Open();
        return connection;
    }

    private static T Scalar<T>(SqliteConnection connection, string sql)
    {
        using var command = connection.CreateCommand();
        command.CommandText = sql;
        return (T)Convert.ChangeType(command.ExecuteScalar()!, typeof(T));
    }

    private static string? ScalarOrNull(SqliteConnection connection, string sql, params (string Name, object Value)[] parameters)
    {
        using var command = connection.CreateCommand();
        command.CommandText = sql;
        foreach (var (name, value) in parameters) command.Parameters.AddWithValue(name, value);
        try
        {
            return command.ExecuteScalar() as string;
        }
        catch (SqliteException)
        {
            return null;
        }
    }

    private static string Sha256(string path)
    {
        using var stream = File.OpenRead(path);
        return Convert.ToHexString(SHA256.HashData(stream));
    }

    private static void TryDelete(string directory)
    {
        try
        {
            if (Directory.Exists(directory)) Directory.Delete(directory, recursive: true);
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
        }
    }
}
