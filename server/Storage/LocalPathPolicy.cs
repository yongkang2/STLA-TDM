namespace StlaTdm.Api.Storage;

// 数据根必须是独立于程序目录的本地位置；映射盘、UNC 和目录联接都按解析后的目标判断。
public static class LocalPathPolicy
{
    public static string Validate(string path)
    {
        if (!Path.IsPathFullyQualified(path))
        {
            throw Reject("须为绝对路径");
        }

        var full = Path.GetFullPath(path);
        if (full.StartsWith(@"\\", StringComparison.Ordinal))
        {
            throw Reject("须为本机磁盘，不能是网络共享或映射盘");
        }

        var resolved = ResolveLinks(full);
        if (resolved.StartsWith(@"\\", StringComparison.Ordinal) || IsNetworkDrive(resolved) || IsNetworkDrive(full))
        {
            throw Reject("须为本机磁盘，不能是网络共享或映射盘");
        }
        if (IsUnder(resolved, AppContext.BaseDirectory))
        {
            throw Reject("不能位于程序目录内");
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
        new("data-dir-invalid", $"STLA_TDM_DATA_DIR 指定的数据目录无效：{reason}。");
}
