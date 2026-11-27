using StlaTdm.Api.Storage.Sqlite;

namespace StlaTdm.Api.Storage.Recovery;

public sealed record RecoveryHealth(string Product, string Version, RecoveryNotice Recovery);

public sealed record RecoveryNotice(string Code, string Message);

public sealed record UseDirectoryRequest(string? Path);

public sealed record RestoreRequest(string? DataDir);

public sealed record MigrateRequest(string? Target);

// A small stand-in for the program, started when the local data cannot be opened. It serves the same page, reports the
// problem through /api/health, and offers the recovery steps; nothing else of the program runs, and no database is opened.
public static class RecoveryHost
{
    // Runs the recovery page until a step is done or the program is closed. It holds the profile's instance lock, so no second
    // instance can open the data while it is being changed.
    public static async Task<int> RunAsync(string[] args, StorageStartupException error)
    {
        var builder = WebApplication.CreateBuilder(args);
        var options = StorageOptions.From(builder.Configuration);
        var profileDir = Path.GetFullPath(options.ProfileDir ?? StorageContext.DefaultProfileDir());
        Directory.CreateDirectory(profileDir);
        using var instanceLock = InstanceLock.Acquire(Path.Combine(profileDir, "instance.lock"));
        var app = Build(builder, error, stopAfterAction: true);
        if (app.Configuration.GetValue("Launch:OpenBrowser", false))
        {
            app.Lifetime.ApplicationStarted.Register(() => BrowserLauncher.Open(app.Urls.FirstOrDefault()));
        }
        await app.RunAsync();
        return 0;
    }

    public static WebApplication Build(WebApplicationBuilder builder, StorageStartupException error, bool stopAfterAction)
    {
        var options = StorageOptions.From(builder.Configuration);
        var profileDir = Path.GetFullPath(options.ProfileDir ?? StorageContext.DefaultProfileDir());
        builder.Services.AddSingleton(new RecoveryService(options, profileDir, error, Migration.LoadEmbedded(), TimeProvider.System));
        var app = builder.Build();

        app.UseDefaultFiles();
        app.UseStaticFiles();
        app.Use(async (context, next) =>
        {
            // Only pages served by this program may change anything: the origin must be this host.
            var unsafeMethod = !HttpMethods.IsGet(context.Request.Method) && !HttpMethods.IsHead(context.Request.Method);
            if (unsafeMethod && context.Request.Path.StartsWithSegments("/api"))
            {
                var origin = context.Request.Headers.Origin.ToString();
                if (origin.Length == 0 || !Uri.TryCreate(origin, UriKind.Absolute, out var uri) || !string.Equals(uri.Authority, context.Request.Host.Value, StringComparison.OrdinalIgnoreCase))
                {
                    await ApiResults.Error(StatusCodes.Status403Forbidden, ErrorCodes.Forbidden, "The request must come from this program's own page.").ExecuteAsync(context);
                    return;
                }
            }
            await next();
        });

        app.MapGet("/api/health", () => new RecoveryHealth("STLA-TDM", AppInfo.Version, new RecoveryNotice(error.Code, error.Message)));
        app.MapGet("/api/recovery", (RecoveryService service) => Results.Json(service.Describe()));
        app.MapPost("/api/recovery/use-directory", (UseDirectoryRequest r, RecoveryService s, IHostApplicationLifetime life) =>
            Step(() => s.UseDirectory(r.Path ?? ""), life, stopAfterAction));
        app.MapPost("/api/recovery/restore-backup", (RestoreRequest r, RecoveryService s, IHostApplicationLifetime life) =>
            Step(() => s.RestoreBackup(string.IsNullOrWhiteSpace(r.DataDir) ? null : r.DataDir), life, stopAfterAction));
        app.MapPost("/api/recovery/start-new", (RecoveryService s, IHostApplicationLifetime life) => Step(s.StartNew, life, stopAfterAction));
        app.MapPost("/api/recovery/migrate-copy", (MigrateRequest r, RecoveryService s, IHostApplicationLifetime life) =>
            Step(() => s.MigrateCopy(r.Target ?? ""), life, stopAfterAction));
        app.Map("/api/{**path}", () => ApiResults.Error(StatusCodes.Status503ServiceUnavailable, ErrorCodes.RecoveryMode, "The program is in recovery mode."));
        app.MapFallbackToFile("index.html");
        return app;
    }

    // After a step the program stops, so that the next start runs every normal check again.
    private static IResult Step(Func<RecoveryResult> action, IHostApplicationLifetime life, bool stopAfterAction)
    {
        try
        {
            var result = action();
            if (stopAfterAction) _ = Task.Run(async () =>
            {
                await Task.Delay(TimeSpan.FromSeconds(2));
                life.StopApplication();
            });
            return Results.Json(new { result.Message, result.DataDir, restartRequired = true });
        }
        catch (RecoveryException e)
        {
            return ApiResults.Error(StatusCodes.Status409Conflict, ErrorCodes.RecoveryFailed, e.Message, e.Code);
        }
    }
}
