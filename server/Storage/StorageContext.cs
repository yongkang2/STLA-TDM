using System.Text.Json;
using System.Security.Principal;
using StlaTdm.Api.Storage.Sqlite;

namespace StlaTdm.Api.Storage;

public sealed class StorageContext : IDisposable
{
    public const string ProductId = "STLA-TDM";

    private readonly InstanceLock _instanceLock;

    private StorageContext(DataPaths paths, StateDatabase database, string profileId, InstanceLock instanceLock)
    {
        Paths = paths;
        Database = database;
        ProfileId = profileId;
        _instanceLock = instanceLock;
    }

    public DataPaths Paths { get; }
    public StateDatabase Database { get; }
    public string ProfileId { get; }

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
                    "本机配置档属于另一个产品或 Windows 用户。请恢复原配置，或按新设备申请审批。");
            }
            if (requested is not null && !LocalPathPolicy.SamePath(requested, profile.DataDir))
            {
                throw new StorageStartupException(
                    "data-dir-conflict",
                    $"已绑定的数据目录为 {profile.DataDir}，与指定的 {requested} 不一致。两个目录均未改动，请选择其一。");
            }
            if (!Directory.Exists(profile.DataDir))
            {
                throw new StorageStartupException(
                    "data-dir-missing",
                    $"已绑定的数据目录 {profile.DataDir} 不存在。请恢复该目录，或在核对后重新指定。");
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
            throw new StorageStartupException("profile-mismatch", "该数据目录属于另一个 Windows 用户，未做任何改动。");
        }

        var profileId = database.GetMeta("profile_id");
        if (profile is not null && profileId is not null && profile.ProfileId != profileId)
        {
            throw new StorageStartupException("profile-mismatch", "数据目录的配置档标识与本机配置不一致，未做任何改动。");
        }
        profileId ??= profile?.ProfileId ?? Guid.NewGuid().ToString("D");

        database.SetMeta("product", ProductId);
        database.SetMeta("windows_sid", sid);
        database.SetMeta("profile_id", profileId);
        WriteProfile(profileFile, new ProfileFile(ProductId, sid, profileId, dataDir));

        return new StorageContext(paths, database, profileId, instanceLock);
    }

    public void Dispose() => _instanceLock.Dispose();

    private static string DefaultProfileDir() =>
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), ProductId);

    private static string CurrentWindowsSid() =>
        WindowsIdentity.GetCurrent().User?.Value ?? throw new StorageStartupException("no-user", "无法确定当前 Windows 用户。");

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
            throw new StorageStartupException("profile-corrupt", $"本机配置档 {path} 无法解析，未做任何改动。请恢复或联系管理员。");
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
