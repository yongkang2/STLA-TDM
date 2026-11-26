namespace StlaTdm.Api.Storage.SharedFolder;

// Windows file-name rules shared by every user-supplied path segment (folders, categories, upload names).
public static class WindowsNameRules
{
    private static readonly string[] Reserved =
    [
        "CON", "PRN", "AUX", "NUL",
        "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8", "COM9",
        "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9",
    ];

    private static readonly char[] InvalidChars = ['<', '>', ':', '"', '/', '\\', '|', '?', '*'];

    public const int MaxSegmentLength = 255;

    public static bool IsValidSegment(string? name)
    {
        if (string.IsNullOrEmpty(name) || name.Length > MaxSegmentLength)
        {
            return false;
        }
        if (name.Any(c => c < ' ') || name.IndexOfAny(InvalidChars) >= 0)
        {
            return false;
        }
        if (name.EndsWith(' ') || name.EndsWith('.'))
        {
            return false;
        }
        var stem = name.Split('.')[0].TrimEnd(' ');
        return !Reserved.Contains(stem, StringComparer.OrdinalIgnoreCase);
    }
}
