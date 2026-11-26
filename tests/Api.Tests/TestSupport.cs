using System.Runtime.Versioning;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;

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

public sealed class MutableTimeProvider : TimeProvider
{
    private DateTimeOffset _now = DateTimeOffset.UtcNow;

    public override DateTimeOffset GetUtcNow() => _now;

    public void Advance(TimeSpan by) => _now += by;
}

public sealed class ApiFactory : WebApplicationFactory<Program>
{
    private readonly TempDirectory _profile;
    private readonly bool _ownsProfile;

    public ApiFactory()
    {
        _profile = new TempDirectory();
        _ownsProfile = true;
    }

    // Starts another instance on an existing profile, for example to simulate replacing the package.
    internal ApiFactory(TempDirectory profile) => _profile = profile;

    public MutableTimeProvider Time { get; } = new();

    // Stands in for business modules: publishes through the real commit log unless a test overrides the behavior.
    public TestOperationHandler Handler { get; } = new();

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseSetting("Storage:ProfileDir", _profile.Path);
        builder.UseSetting("Sync:Background", "false");
        builder.ConfigureServices(services =>
        {
            services.AddSingleton<TimeProvider>(Time);
            services.AddSingleton<StlaTdm.Api.Features.Sync.IOperationHandler>(Handler);
        });
    }

    protected override void Dispose(bool disposing)
    {
        base.Dispose(disposing);
        if (disposing && _ownsProfile)
        {
            _profile.Dispose();
        }
    }
}
