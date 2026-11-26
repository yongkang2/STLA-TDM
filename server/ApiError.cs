namespace StlaTdm.Api;

// Stable error codes: the browser handles each code separately. Keep web/src/api/client.ts in sync when adding one.
public static class ErrorCodes
{
    public const string SharedDisconnected = "shared-disconnected";
    public const string Forbidden = "forbidden";
    public const string VersionConflict = "version-conflict";
    public const string NameConflict = "name-conflict";
    public const string NotFound = "not-found";
}

public sealed record ApiErrorBody(string Code, string Message);
