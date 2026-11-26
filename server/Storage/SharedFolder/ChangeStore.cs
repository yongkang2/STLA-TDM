using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace StlaTdm.Api.Storage.SharedFolder;

// The body of each published change lives in its own never-overwritten file next to the log; the receipt
// carries only its SHA-256, so readers can verify what they load and nobody can alter history unnoticed.
public sealed class ChangeStore(string scopeDirectory)
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    private string Path_(string opId) => Path.Combine(scopeDirectory, "changes", opId + ".json");

    public static string Digest(string json) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(json)));

    public static string Serialize<T>(T payload) => JsonSerializer.Serialize(payload, Json);

    // Writes the change if it is new. The same operation ID with the same content is fine (a retry);
    // different content under the same ID is a conflict.
    public string Write(string opId, string json)
    {
        var digest = Digest(json);
        var path = Path_(opId);
        Directory.CreateDirectory(System.IO.Path.GetDirectoryName(path)!);
        if (File.Exists(path))
        {
            return Digest(File.ReadAllText(path)) == digest
                ? digest
                : throw new CommitConflictException(ErrorCodes.NameConflict, "That operation ID was already used for different content.");
        }

        var temp = path + "." + Guid.NewGuid().ToString("N") + ".tmp";
        File.WriteAllText(temp, json);
        try
        {
            File.Move(temp, path, overwrite: false);
        }
        catch (IOException) when (File.Exists(path))
        {
            File.Delete(temp);
        }
        return digest;
    }

    public JsonElement ReadVerified(string opId, string expectedDigest)
    {
        var path = Path_(opId);
        if (!File.Exists(path))
        {
            throw new SharedFolderException(ErrorCodes.LogCorrupt, $"The change file for operation {opId} is missing.");
        }
        var json = File.ReadAllText(path);
        if (Digest(json) != expectedDigest)
        {
            throw new SharedFolderException(ErrorCodes.LogCorrupt, $"The change file for operation {opId} does not match its receipt.");
        }
        return JsonDocument.Parse(json).RootElement.Clone();
    }
}
