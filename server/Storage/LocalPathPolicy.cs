namespace StlaTdm.Api.Storage;

// The data root must be a local location independent of the program directory; mapped drives, UNC paths, and junctions are judged by their resolved target.
public static class LocalPathPolicy
{
    public static string Validate(string path)
    {
        if (!Path.IsPathFullyQualified(path))
        {
            throw Reject("it must be an absolute path");
        }

        var full = Path.GetFullPath(path);
        if (full.StartsWith(@"\\", StringComparison.Ordinal))
        {
            throw Reject("it must be a local disk, not a network share or mapped drive");
        }

        var resolved = ResolveLinks(full);
        if (resolved.StartsWith(@"\\", StringComparison.Ordinal) || IsNetworkDrive(resolved) || IsNetworkDrive(full))
        {
            throw Reject("it must be a local disk, not a network share or mapped drive");
        }
        if (IsUnder(resolved, AppContext.BaseDirectory))
        {
            throw Reject("it cannot be inside the program directory");
        }
        return resolved;
    }

    public static bool SamePath(string a, string b) =>
        string.Equals(Path.TrimEndingDirectorySeparator(a), Path.TrimEndingDirectorySeparator(b), StringComparison.OrdinalIgnoreCase);

    private static string ResolveLinks(string fullPath)
    {
        var root = Path.GetPathRoot(fullPath)!;
        var current = root;
        foreach (var segment in fullPath[root.Length..].Split(Path.DirectorySeparatorChar, StringSplitOptions.RemoveEmptyEntries))
        {
            current = Path.Combine(current, segment);
            if (Directory.Exists(current) && new DirectoryInfo(current).ResolveLinkTarget(true) is { } target)
            {
                current = target.FullName;
            }
        }
        return current;
    }

    private static bool IsNetworkDrive(string fullPath)
    {
        var root = Path.GetPathRoot(fullPath);
        return root is { Length: >= 2 } && root[1] == ':' && new DriveInfo(root).DriveType == DriveType.Network;
    }

    private static bool IsUnder(string path, string directory)
    {
        var parent = Path.TrimEndingDirectorySeparator(Path.GetFullPath(directory)) + Path.DirectorySeparatorChar;
        return (Path.TrimEndingDirectorySeparator(path) + Path.DirectorySeparatorChar).StartsWith(parent, StringComparison.OrdinalIgnoreCase);
    }

    private static StorageStartupException Reject(string reason) =>
        new("data-dir-invalid", $"The data directory given in STLA_TDM_DATA_DIR is invalid: {reason}.");
}
