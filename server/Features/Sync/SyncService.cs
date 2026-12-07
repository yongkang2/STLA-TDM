using System.Security.Claims;
using StlaTdm.Api.Features.Identity;
using StlaTdm.Api.Storage.SharedFolder;

namespace StlaTdm.Api.Features.Sync;

// Retries queued operations in the background: every 25 to 35 seconds, backing off when the log is busy.
public sealed class SyncService(SyncEngine engine, IConfiguration configuration, ILogger<SyncService> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        if (!configuration.GetValue("Sync:Background", true))
        {
            return;
        }
        var consecutiveBusy = 0;
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                var result = await engine.RunAsync(stoppingToken);
                consecutiveBusy = result.LockBusy ? consecutiveBusy + 1 : 0;
                var delay = result.LockBusy
                    ? BusyBackoff.Next(consecutiveBusy, Random.Shared.NextDouble())
                    : BusyBackoff.Polling(Random.Shared.NextDouble());
                await Task.Delay(delay, stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                return;
            }
            catch (Exception e)
            {
                logger.LogError(e, "Background sync failed at stage run.");
                await Task.Delay(TimeSpan.FromSeconds(60), stoppingToken);
            }
        }
    }
}

public sealed record SyncStatusResponse(int Pending, int Blocked, int Conflict, DateTimeOffset? LastSuccessAt, bool Running, int RecycledProjectBlocked);

public static class SyncEndpoints
{
    public static void MapSync(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/sync");
        group.MapGet("/", (HttpContext context, OutboxStore outbox, SyncEngine engine) => Results.Json(Describe(context, outbox, engine)));
        group.MapPost("/retry", async (HttpContext context, OutboxStore outbox, SyncEngine engine, CancellationToken cancellationToken) =>
        {
            try
            {
                await engine.RunAsync(cancellationToken, retryRecycledProjects: true);
                return Results.Json(Describe(context, outbox, engine));
            }
            catch (SharedFolderException e) when (e.Code == ErrorCodes.UnsupportedFormat)
            {
                return ApiResults.Error(409, e.Code, e.Message);
            }
        });
    }

    private static SyncStatusResponse Describe(HttpContext context, OutboxStore outbox, SyncEngine engine)
    {
        var counts = outbox.Counts(context.User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        return new SyncStatusResponse(counts.Pending, counts.Blocked, counts.Conflict, engine.LastSuccessAt(), engine.IsRunning, counts.RecycledProjectBlocked);
    }
}
