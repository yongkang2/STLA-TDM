namespace StlaTdm.Api;

// 稳定的错误码，浏览器按码分别处理；新增码须同步 web/src/api/client.ts。
public static class ErrorCodes
{
    public const string SharedDisconnected = "shared-disconnected";
    public const string Forbidden = "forbidden";
    public const string VersionConflict = "version-conflict";
    public const string NameConflict = "name-conflict";
    public const string NotFound = "not-found";
}

public sealed record ApiErrorBody(string Code, string Message);
