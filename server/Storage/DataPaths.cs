namespace StlaTdm.Api.Storage;

public sealed record DataPaths(string ProfileDir, string DataDir)
{
    public string ProfileFile => Path.Combine(ProfileDir, "profile.json");
    public string InstanceLock => Path.Combine(ProfileDir, "instance.lock");
    public string StateDatabase => Path.Combine(DataDir, "state.sqlite");
    public string Keys => Path.Combine(DataDir, "keys");
    public string Cache => Path.Combine(DataDir, "cache");
    public string Backups => Path.Combine(DataDir, "backups");
    public string Logs => Path.Combine(DataDir, "logs");

    public void CreateDirectories()
    {
        foreach (var directory in new[] { ProfileDir, DataDir, Keys, Cache, Backups, Logs })
        {
            Directory.CreateDirectory(directory);
        }
    }
}
