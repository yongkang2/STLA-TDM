using System.Text.Json;
using System.Text.RegularExpressions;
using StlaTdm.Api.Storage.SharedFolder;

namespace StlaTdm.Api.Features.Team;

// Reads and writes the team roster and join requests under <shared>\.stla-tdm\team. Blocking file work;
// callers wrap it in SharedIo.
public sealed partial class RosterStore
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { WriteIndented = true };

    [GeneratedRegex(@"^[0-9a-fA-F-]{36}_[0-9a-fA-F-]{36}$")]
    private static partial Regex RequestKeyPattern();

    public static bool IsValidRequestKey(string key) => RequestKeyPattern().IsMatch(key);

    private static string TeamDir(string shared) => Path.Combine(shared, SharedFolderProbe.ControlDirectoryName, "team");
    private static string RosterPath(string shared) => Path.Combine(TeamDir(shared), "roster.json");
    private static string RequestsDir(string shared) => Path.Combine(TeamDir(shared), "requests");

    public Roster? ReadRoster(string shared)
    {
        if (!Directory.Exists(shared))
        {
            throw new DirectoryNotFoundException("The shared folder cannot be reached.");
        }
        var path = RosterPath(shared);
        if (!File.Exists(path))
        {
            return null;
        }
        Roster roster;
        try
        {
            roster = JsonSerializer.Deserialize<Roster>(File.ReadAllText(path), Json)
                ?? throw new JsonException("The team roster is empty.");
        }
        catch (JsonException)
        {
            throw new SharedFolderException(ErrorCodes.RosterCorrupt, "The team roster cannot be parsed; publishing is paused until it is restored.");
        }
        if (roster.FormatVersion > Roster.CurrentFormat)
        {
            throw new SharedFolderException(ErrorCodes.UnsupportedFormat, "The team roster was written by a newer STLA-TDM version.");
        }
        return roster;
    }

    // Creates the roster only if none exists; the first caller wins.
    public bool TryCreateRoster(string shared, Roster roster)
    {
        Directory.CreateDirectory(RequestsDir(shared));
        var temp = Path.Combine(TeamDir(shared), $"roster.{Guid.NewGuid():N}.tmp");
        File.WriteAllText(temp, JsonSerializer.Serialize(roster, Json));
        try
        {
            File.Move(temp, RosterPath(shared), overwrite: false);
            return true;
        }
        catch (IOException) when (File.Exists(RosterPath(shared)))
        {
            File.Delete(temp);
            return false;
        }
    }

    // Read-modify-write under an exclusive lock file so two administrators cannot overwrite each other.
    public Roster UpdateRoster(string shared, Func<Roster, Roster> change, Action? completed = null)
    {
        Directory.CreateDirectory(TeamDir(shared));
        using var handle = AcquireLock(Path.Combine(TeamDir(shared), "roster.lock"));
        var current = ReadRoster(shared) ?? throw new SharedFolderException(ErrorCodes.TeamNotFound, "There is no team on this shared folder.");
        var updated = change(current);
        if (ReferenceEquals(updated, current)) return current;
        var next = updated with { Version = current.Version + 1 };
        var temp = Path.Combine(TeamDir(shared), $"roster.{Guid.NewGuid():N}.tmp");
        File.WriteAllText(temp, JsonSerializer.Serialize(next, Json));
        File.Move(temp, RosterPath(shared), overwrite: true);
        completed?.Invoke();
        return next;
    }

    public void EnableRecycleFormat(string shared)
    {
        if (ReadRoster(shared)?.FormatVersion >= Roster.RecycleFormat) return;
        UpdateRoster(shared, current => current.FormatVersion >= Roster.RecycleFormat
            ? current : current with { FormatVersion = Roster.RecycleFormat });
    }

    public void WriteRequest(string shared, JoinRequest request)
    {
        Directory.CreateDirectory(RequestsDir(shared));
        var path = Path.Combine(RequestsDir(shared), request.Key + ".json");
        var temp = path + $".{Guid.NewGuid():N}.tmp";
        File.WriteAllText(temp, JsonSerializer.Serialize(request, Json));
        try
        {
            File.Move(temp, path, overwrite: false);
        }
        catch (IOException) when (File.Exists(path))
        {
            File.Delete(temp);
        }
    }

    public JoinRequest? ReadRequest(string shared, string key)
    {
        var path = Path.Combine(RequestsDir(shared), key + ".json");
        try
        {
            return JsonSerializer.Deserialize<JoinRequest>(File.ReadAllText(path), Json);
        }
        catch (IOException error) when (error is FileNotFoundException or DirectoryNotFoundException)
        {
            return null;
        }
    }

    public List<JoinRequest> ListRequests(string shared)
    {
        var directory = RequestsDir(shared);
        if (!Directory.Exists(directory))
        {
            return [];
        }
        var requests = new List<JoinRequest>();
        foreach (var file in Directory.GetFiles(directory, "*.json"))
        {
            if (ReadRequest(shared, Path.GetFileNameWithoutExtension(file)) is { } request)
            {
                requests.Add(request);
            }
        }
        return requests.OrderBy(r => r.RequestedAt).ToList();
    }

    public void DeleteRequest(string shared, string key) =>
        File.Delete(Path.Combine(RequestsDir(shared), key + ".json"));

    private static FileStream AcquireLock(string path)
    {
        var deadline = DateTime.UtcNow.AddSeconds(3);
        while (true)
        {
            try
            {
                return new FileStream(path, FileMode.OpenOrCreate, FileAccess.ReadWrite, FileShare.None);
            }
            catch (IOException) when (DateTime.UtcNow < deadline)
            {
                Thread.Sleep(Random.Shared.Next(20, 80));
            }
        }
    }
}
