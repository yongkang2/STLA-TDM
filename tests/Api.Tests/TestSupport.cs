using System.Runtime.Versioning;
using Microsoft.AspNetCore.Mvc.Testing;

[assembly: SupportedOSPlatform("windows")]

namespace StlaTdm.Api.Tests;

public sealed class TempDirectory : IDisposable
{
    public string Path { get; } = System.IO.Path.Combine(System.IO.Path.GetTempPath(), "stla-tdm-tests", Guid.NewGuid().ToString("N"));

    public TempDirectory() => Directory.CreateDirectory(Path);

    public void Dispose()
    {
        try
        {
            Directory.Delete(Path, recursive: true);
        }
        catch (IOException)
        {
        }
    }
}

public sealed class ApiFactory : WebApplicationFactory<Program>
{
    private readonly TempDirectory _profile = new();

    protected override void ConfigureWebHost(Microsoft.AspNetCore.Hosting.IWebHostBuilder builder) =>
        builder.UseSetting("Storage:ProfileDir", _profile.Path);

    protected override void Dispose(bool disposing)
    {
        base.Dispose(disposing);
        if (disposing)
        {
            _profile.Dispose();
        }
    }
}
