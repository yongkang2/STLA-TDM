using System.Reflection;
using System.Runtime.Versioning;

[assembly: SupportedOSPlatform("windows")]

namespace StlaTdm.Api;

public static class AppInfo
{
    public static string Version { get; } =
        typeof(AppInfo).Assembly.GetCustomAttribute<AssemblyInformationalVersionAttribute>()?.InformationalVersion.Split('+')[0]
        ?? "0.0.0";
}

public sealed record HealthResponse(string Product, string Version);
