namespace StlaTdm.Api.Storage.SharedFolder;

public sealed class SharedPathException(string reason) : Exception(reason);

// Validates the team shared directory the user types in: an absolute Windows path (drive letter or UNC)
// whose segments follow Windows naming rules and that stays clear of this computer's own data.
public static class SharedPathPolicy
{
    public static string Validate(string? input, DataPaths localPaths)
    {
        var text = input?.Trim();
        if (string.IsNullOrEmpty(text))
        {
            throw new SharedPathException("The path is empty.");
        }
        if (!Path.IsPathFullyQualified(text) || text.StartsWith(@"\\?\", StringComparison.Ordinal) || text.StartsWith(@"\\.\", StringComparison.Ordinal))
        {
            throw new SharedPathException("The path must be a full Windows path such as \\\\server\\share\\TDM or Z:\\TDM.");
        }

        string full;
        try
        {
            full = Path.GetFullPath(text);
        }
        catch (Exception e) when (e is ArgumentException or NotSupportedException or PathTooLongException)
        {
            throw new SharedPathException("The path is not a valid Windows path.");
        }
        var root = Path.GetPathRoot(full)!;
        var rootSegments = root.StartsWith(@"\\", StringComparison.Ordinal)
            ? root.Split('\\', StringSplitOptions.RemoveEmptyEntries)
            : [];
        var rest = full[root.Length..].Split('\\', StringSplitOptions.RemoveEmptyEntries);

        if (rootSegments.Length == 1 && rest.Length == 0)
        {
            throw new SharedPathException("A UNC path needs both a server and a share name.");
        }
        foreach (var segment in rootSegments.Concat(rest))
        {
            if (!WindowsNameRules.IsValidSegment(segment))
            {
                throw new SharedPathException($"'{segment}' is not a valid Windows folder name.");
            }
        }

        var normalized = Path.TrimEndingDirectorySeparator(full);
        if (normalized.Length < root.Length)
        {
            normalized = root;
        }
        foreach (var local in new[] { localPaths.DataDir, localPaths.ProfileDir })
        {
            if (IsSameOrInside(normalized, local))
            {
                throw new SharedPathException("The shared folder cannot be this computer's STLA-TDM data directory.");
            }
        }
        return normalized;
    }

    private static bool IsSameOrInside(string path, string directory)
    {
        var parent = Path.TrimEndingDirectorySeparator(Path.GetFullPath(directory));
        var child = Path.TrimEndingDirectorySeparator(path);
        return child.Equals(parent, StringComparison.OrdinalIgnoreCase)
            || child.StartsWith(parent + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase);
    }
}
