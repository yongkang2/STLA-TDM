using System.Text.Json;

namespace StlaTdm.Api.Storage;

// `profile.json`, kept in the fixed profile directory outside the program directory: which product, Windows user, and data
// directory this profile is bound to.
public sealed record ProfileFile(string Product, string WindowsSid, string ProfileId, string DataDir);

public static class ProfileStore
{
    public static ProfileFile? Read(string path)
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

    public static void Write(string path, ProfileFile profile)
    {
        var temp = path + ".tmp";
        File.WriteAllText(temp, JsonSerializer.Serialize(profile, new JsonSerializerOptions { WriteIndented = true }));
        File.Move(temp, path, overwrite: true);
    }

    // Keeps the current file under a timestamped name before it is replaced or removed, so a recovery step can be undone by hand.
    public static void KeepCopy(string path, DateTimeOffset now)
    {
        if (File.Exists(path))
        {
            File.Copy(path, $"{path}.{now:yyyyMMddHHmmss}.bak", overwrite: false);
        }
    }
}
