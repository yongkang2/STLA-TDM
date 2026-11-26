using System.Text.Json;
using System.Security.Principal;
using StlaTdm.Api.Storage.Sqlite;

namespace StlaTdm.Api.Storage;

public sealed class StorageContext : IDisposable
{
    public const string ProductId = "STLA-TDM";

    private readonly InstanceLock _instanceLock;

    private StorageContext(DataPaths paths, StateDatabase database, string profileId, string windowsSid, InstanceLock instanceLock)
    {
        Paths = paths;
        Database = database;
        ProfileId = profileId;
        WindowsSid = windowsSid;
        _instanceLock = instanceLock;
    }

    public DataPaths Paths { get; }
    public StateDatabase Database { get; }
    public string ProfileId { get; }
    public string WindowsSid { get; }

    // One Windows user's profile on one computer is the "device" that the team roster approves.
    public string DeviceId => ProfileId;

    public static StorageContext Open(StorageOptions options, IReadOnlyList<Migration>? migrations = null)
    {
        var profileDir = Path.GetFullPath(options.ProfileDir ?? DefaultProfileDir());
        Directory.CreateDirectory(profileDir);
        var instanceLock = InstanceLock.Acquire(Path.Combine(profileDir, "instance.lock"));
        try
        {
            return OpenLocked(options, profileDir, migrations ?? Migration.LoadEmbedded(), instanceLock);
        }
        catch
        {
            instanceLock.Dispose();
            throw;
        }
    }

    private static StorageContext OpenLocked(
        StorageOptions options, string profileDir, IReadOnlyList<Migration> migrations, InstanceLock instanceLock)
    {
        var sid = options.WindowsSid ?? CurrentWindowsSid();
        var profileFile = Path.Combine(profileDir, "profile.json");
        var profile = ReadProfile(profileFile);
        var requested = options.DataDir is null ? null : LocalPathPolicy.Validate(options.DataDir);

        string dataDir;
        if (profile is not null)
        {
            if (profile.Product != ProductId || profile.WindowsSid != sid)
            {
                throw new StorageStartupException(
                    "profile-mismatch",
                    "The local profile belongs to another product or Windows user. Restore the original profile, or request device approval as a new device.");
            }
            if (requested is not null && !LocalPathPolicy.SamePath(requested, profile.DataDir))
            {
                throw new StorageStartupException(
                    "data-dir-conflict",
                    $"The bound data directory is {profile.DataDir}, which differs from the requested {requested}. Neither directory was changed; choose one.");
            }
            if (!Directory.Exists(profile.DataDir))
            {
                throw new StorageStartupException(
                    "data-dir-missing",
                    $"The bound data directory {profile.DataDir} does not exist. Restore it, or specify a new one after verifying.");
            }
            dataDir = profile.DataDir;
        }
        else
        {
            dataDir = requested ?? Path.Combine(profileDir, "data");
        }

        var paths = new DataPaths(profileDir, dataDir);
        paths.CreateDirectories();
        var database = StateDatabase.Open(paths, migrations);

        var storedSid = database.GetMeta("windows_sid");
        if (storedSid is not null && storedSid != sid)
        {
            throw new StorageStartupException("profile-mismatch", "This data directory belongs to another Windows user. Nothing was changed.");
        }

        var profileId = database.GetMeta("profile_id");
        if (profile is not null && profileId is not null && profile.ProfileId != profileId)
        {
            throw new StorageStartupException("profile-mismatch", "The data directory's profile ID does not match the local profile. Nothing was changed.");
        }
        profileId ??= profile?.ProfileId ?? Guid.NewGuid().ToString("D");

        database.SetMeta("product", ProductId);
        database.SetMeta("windows_sid", sid);
        database.SetMeta("profile_id", profileId);
        WriteProfile(profileFile, new ProfileFile(ProductId, sid, profileId, dataDir));

        return new StorageContext(paths, database, profileId, sid, instanceLock);
    }

    public void Dispose() => _instanceLock.Dispose();

    private static string DefaultProfileDir() =>
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), ProductId);

    private static string CurrentWindowsSid() =>
        WindowsIdentity.GetCurrent().User?.Value ?? throw new StorageStartupException("no-user", "Cannot determine the current Windows user.");

    private static ProfileFile? ReadProfile(string path)
    {
        if (!File.Exists(path))
        {
            return null;
        }
        try
        {
            return JsonSerializer.Deserialize<ProfileFile>(File.ReadAllText(path));
        }
        catch (JsonException)
        {
            throw new StorageStartupException("profile-corrupt", $"The local profile {path} cannot be parsed. Nothing was changed; restore it or contact an administrator.");
        }
    }

    private static void WriteProfile(string path, ProfileFile profile)
    {
        var temp = path + ".tmp";
        File.WriteAllText(temp, JsonSerializer.Serialize(profile, new JsonSerializerOptions { WriteIndented = true }));
        File.Move(temp, path, overwrite: true);
    }

    private sealed record ProfileFile(string Product, string WindowsSid, string ProfileId, string DataDir);
}
