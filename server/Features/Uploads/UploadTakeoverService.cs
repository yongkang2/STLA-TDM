using StlaTdm.Api.Features.Catalog;
using StlaTdm.Api.Features.Identity;
using StlaTdm.Api.Features.Team;
using StlaTdm.Api.Features.Workspace;

namespace StlaTdm.Api.Features.Uploads;

// While the program runs on an approved computer, finishes publishes that other computers left unfinished.
// This is the regular check; opening the app on a project does the same through the takeover endpoint.
public sealed class UploadTakeoverService(
    AccountStore accounts, TeamService team, WorkspaceStore workspace, CatalogService catalog, UploadMaintenance maintenance,
    IConfiguration configuration, ILogger<UploadTakeoverService> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        if (!configuration.GetValue("Sync:Background", true))
        {
            return;
        }
        await Task.Delay(TimeSpan.FromSeconds(20), stoppingToken);
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await RunOnceAsync();
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                return;
            }
            catch (Exception e)
            {
                logger.LogWarning(e, "Checking for unfinished publishes stopped at stage scan.");
            }
            await Task.Delay(TimeSpan.FromSeconds(60 + 30 * Random.Shared.NextDouble()), stoppingToken);
        }
    }

    // The computer acts as the first approved account on it; the receipt records that member next to the original one.
    private async Task RunOnceAsync()
    {
        if (workspace.Get() is null)
        {
            return;
        }
        string? taker = null;
        foreach (var account in accounts.All())
        {
            var status = await team.GetStatusAsync(account);
            if (status.IsApproved && !status.Offline && status.MemberId is not null)
            {
                taker = status.MemberId;
                break;
            }
        }
        if (taker is null)
        {
            return;
        }
        foreach (var project in (await catalog.GetAsync()).Projects.Where(p => !p.Archived))
        {
            try
            {
                var report = await maintenance.TakeOverAsync(project.Id, taker);
                if (report.Completed + report.NeedsAttention > 0)
                {
                    logger.LogInformation("Takeover in project {Project}: {Completed} finished, {Attention} need attention.", project.Id, report.Completed, report.NeedsAttention);
                }
            }
            catch (Exception e) when (e is not OperationCanceledException)
            {
                logger.LogWarning("Takeover in project {Project} stopped at stage scan: {Message}", project.Id, e.Message);
            }
        }
    }
}
