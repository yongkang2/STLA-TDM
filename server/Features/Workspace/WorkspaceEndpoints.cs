using System.Diagnostics;
using System.Security.Claims;
using StlaTdm.Api.Storage;
using StlaTdm.Api.Storage.SharedFolder;

namespace StlaTdm.Api.Features.Workspace;

public sealed record WorkspaceRequest(string? SharedPath);

public sealed record WorkspaceResponse(
    bool Configured,
    string? SharedPath,
    SharedFolderState State,
    string? Detail,
    DateTimeOffset? CheckedAt,
    DateTimeOffset? LastConnectedAt);

public sealed record ComputerResponse(string ComputerName, string WindowsUser, string DataPath, string Version);

public static class WorkspaceEndpoints
{
    public static void MapWorkspace(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/workspace");
        group.MapGet("/", (WorkspaceStore store, SharedFolderMonitor monitor) => Results.Json(Describe(store, monitor)));
        group.MapGet("/release", async (WorkspaceStore store, SharedFolderMonitor monitor) =>
        {
            if (store.Get() is not { } config || monitor.Current.State is not (SharedFolderState.Connected or SharedFolderState.ReadOnly))
                return Results.NoContent();
            try
            {
                var latest = await SharedIo.RunAsync(() =>
                {
                    var file = new FileInfo(Path.Combine(config.SharedPath, SharedFolderProbe.ControlDirectoryName, "latest-version.txt"));
                    return file.Exists && file.Length <= 64 ? File.ReadAllText(file.FullName).Trim() : "";
                }, TimeSpan.FromSeconds(2));
                return Version.TryParse(latest, out var available) && Version.TryParse(AppInfo.Version, out var current) && available > current
                    ? Results.Json(new { version = available.ToString() })
                    : Results.NoContent();
            }
            catch (SharedFolderException)
            {
                return Results.NoContent();
            }
        });
        group.MapPost("/check", CheckNow);
        group.MapPut("/", Configure);

        var computer = app.MapGroup("/api/computer");
        computer.MapGet("/", (StorageContext storage) =>
            Results.Json(new ComputerResponse(Environment.MachineName, Environment.UserName, storage.Paths.DataDir, AppInfo.Version)));
        computer.MapPost("/open-data", (StorageContext storage) =>
        {
            Process.Start(new ProcessStartInfo("explorer.exe", $"\"{storage.Paths.DataDir}\"") { UseShellExecute = true });
            return Results.NoContent();
        });
    }

    internal static WorkspaceResponse Describe(WorkspaceStore store, SharedFolderMonitor monitor)
    {
        var config = store.Get();
        var status = monitor.Current;
        if (config is null)
        {
            return new WorkspaceResponse(false, null, SharedFolderState.NotConfigured, null, null, null);
        }
        var state = status.State == SharedFolderState.NotConfigured ? SharedFolderState.Checking : status.State;
        return new WorkspaceResponse(true, config.SharedPath, state, status.Detail, status.CheckedAt, status.LastConnectedAt);
    }

    private static async Task<IResult> CheckNow(WorkspaceStore store, SharedFolderMonitor monitor, CancellationToken cancellationToken)
    {
        if (store.Get() is { } config)
        {
            await monitor.CheckAsync(config.SharedPath, cancellationToken);
        }
        return Results.Json(Describe(store, monitor));
    }

    private static async Task<IResult> Configure(
        WorkspaceRequest request, HttpContext context, WorkspaceStore store, SharedFolderMonitor monitor,
        StorageContext storage, CancellationToken cancellationToken)
    {
        string path;
        try
        {
            path = SharedPathPolicy.Validate(request.SharedPath, storage.Paths);
        }
        catch (SharedPathException e)
        {
            return ApiResults.Error(400, ErrorCodes.SharedPathInvalid, e.Message, "sharedPath");
        }

        var status = await monitor.TestAsync(path, cancellationToken);
        if (status.State == SharedFolderState.Disconnected)
        {
            return ApiResults.Error(409, ErrorCodes.SharedDisconnected, status.Detail ?? "The shared folder cannot be reached.", "sharedPath");
        }
        if (status.State == SharedFolderState.ReadOnly)
        {
            return ApiResults.Error(409, ErrorCodes.SharedPermissionDenied, status.Detail ?? "This Windows user cannot write to the shared folder.", "sharedPath");
        }

        store.Save(path, context.User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        monitor.Adopt(status);
        return Results.Json(Describe(store, monitor));
    }
}
