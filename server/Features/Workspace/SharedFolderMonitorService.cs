using StlaTdm.Api.Storage.SharedFolder;

namespace StlaTdm.Api.Features.Workspace;

// Re-checks the configured shared folder in the background every 25 to 35 seconds.
public sealed class SharedFolderMonitorService(WorkspaceStore store, SharedFolderMonitor monitor) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                if (store.Get() is { } config)
                {
                    await monitor.CheckAsync(config.SharedPath, stoppingToken);
                }
                await Task.Delay(TimeSpan.FromSeconds(Random.Shared.Next(25, 36)), stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                return;
            }
        }
    }
}
