using System.Text.Json;
using System.Text.Json.Serialization;
using StlaTdm.Api;
using StlaTdm.Api.Features.Identity;
using StlaTdm.Api.Features.Catalog;
using StlaTdm.Api.Features.Experiments;
using StlaTdm.Api.Features.Overview;
using StlaTdm.Api.Features.Uploads;
using StlaTdm.Api.Features.Search;
using StlaTdm.Api.Features.Team;
using StlaTdm.Api.Features.Sync;
using StlaTdm.Api.Features.Workspace;
using StlaTdm.Api.Storage;
using StlaTdm.Api.Storage.Logging;
using StlaTdm.Api.Storage.Recovery;
using StlaTdm.Api.Storage.SharedFolder;

BrowserLauncher.UseProgramDirectoryWhenPublished();

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton(sp => StorageContext.Open(StorageOptions.From(sp.GetRequiredService<IConfiguration>())));
builder.Services.ConfigureHttpJsonOptions(options =>
    options.SerializerOptions.Converters.Add(new JsonStringEnumConverter(JsonNamingPolicy.CamelCase)));
builder.Services.AddIdentityFeature();
builder.Services.AddSingleton(sp => new WorkspaceStore(sp.GetRequiredService<StorageContext>().Database, sp.GetRequiredService<TimeProvider>()));
builder.Services.AddSingleton(sp => new SharedFolderMonitor(SharedFolderProbe.Run, sp.GetRequiredService<TimeProvider>(), TimeSpan.FromSeconds(10)));
builder.Services.AddHostedService<SharedFolderMonitorService>();
builder.Services.AddSingleton<RosterStore>();
builder.Services.AddSingleton<IOperationHandler>(sp => new ExperimentOperationHandler(ExperimentActions.Create, sp.GetRequiredService<CatalogService>(), sp.GetRequiredService<RosterStore>()));
builder.Services.AddSingleton<IOperationHandler>(sp => new ExperimentOperationHandler(ExperimentActions.Update, sp.GetRequiredService<CatalogService>(), sp.GetRequiredService<RosterStore>()));
builder.Services.AddSingleton<IOperationHandler>(sp => new ExperimentOperationHandler(ExperimentActions.Validity, sp.GetRequiredService<CatalogService>(), sp.GetRequiredService<RosterStore>()));
builder.Services.AddSingleton(sp => new ExperimentIndex(sp.GetRequiredService<StorageContext>().Database));
builder.Services.AddSingleton(sp => new CacheBudget(sp.GetRequiredService<StorageContext>().Database, sp.GetRequiredService<StorageContext>().Paths,
    sp.GetRequiredService<TimeProvider>(), sp.GetRequiredService<IConfiguration>()));
builder.Services.AddSingleton(sp => new UploadStore(sp.GetRequiredService<StorageContext>().Database, sp.GetRequiredService<TimeProvider>()));
builder.Services.AddSingleton<IOperationHandler>(sp => new UploadPublishHandler(sp.GetRequiredService<CatalogService>(), sp.GetRequiredService<RosterStore>(), sp.GetRequiredService<UploadStore>(), sp.GetRequiredService<StorageContext>()));
builder.Services.AddSingleton<UploadService>();
builder.Services.AddSingleton<IOperationHandler>(sp => new UploadWithdrawHandler(sp.GetRequiredService<CatalogService>(), sp.GetRequiredService<RosterStore>()));
builder.Services.AddSingleton<UploadAccess>();
builder.Services.AddSingleton<WorkspaceBackup>();
builder.Services.AddSingleton(sp => new UploadMaintenance(sp.GetRequiredService<CatalogService>(), sp.GetServices<IOperationHandler>().OfType<UploadPublishHandler>().Single(), sp.GetRequiredService<WorkspaceStore>(), sp.GetRequiredService<TimeProvider>()));
builder.Services.AddHostedService<UploadTakeoverService>();
builder.Services.AddSingleton<ExperimentService>();
builder.Services.AddSingleton<OrganizationService>();
builder.Services.AddSingleton<OverviewService>();
builder.Services.AddSingleton(sp => new CatalogService(
    sp.GetRequiredService<WorkspaceStore>(), sp.GetRequiredService<StorageContext>().Database, sp.GetRequiredService<TimeProvider>(),
    sp.GetRequiredService<OutboxStore>(), sp.GetRequiredService<RosterStore>()));
builder.Services.AddSingleton(sp => new OutboxStore(sp.GetRequiredService<StorageContext>().Database, sp.GetRequiredService<TimeProvider>()));
builder.Services.AddSingleton<SyncEngine>(sp => new SyncEngine(
    sp.GetRequiredService<OutboxStore>(), sp.GetRequiredService<WorkspaceStore>(), sp.GetRequiredService<TeamService>(),
    sp.GetRequiredService<AccountStore>(), sp.GetServices<IOperationHandler>(), sp.GetRequiredService<StorageContext>().Database,
    sp.GetRequiredService<TimeProvider>(), sp.GetRequiredService<ILogger<SyncEngine>>()));
builder.Services.AddHostedService<SyncService>();
builder.Services.AddSingleton(sp => new TeamService(
    sp.GetRequiredService<WorkspaceStore>(), sp.GetRequiredService<RosterStore>(), sp.GetRequiredService<StorageContext>(),
    sp.GetRequiredService<StorageContext>().Database, sp.GetRequiredService<TimeProvider>()));
var app = builder.Build();

try
{
    var storage = app.Services.GetRequiredService<StorageContext>();
    app.Services.GetRequiredService<ILoggerFactory>().AddProvider(new RotatingFileLoggerProvider(storage.Paths.Logs));
}
catch (StorageStartupException e)
{
    Console.Error.WriteLine($"[{e.Code}] {e.Message}");
    if (e.Code == "instance-running")
    {
        // Starting the program again just brings the open one to the front.
        if (builder.Configuration.GetValue("Launch:OpenBrowser", false)) BrowserLauncher.Open(builder.Configuration["Kestrel:Endpoints:Http:Url"]);
        return 2;
    }
    // Anything else about the local data: show the recovery page instead of leaving the person with a closed window.
    await app.DisposeAsync();
    return await RecoveryHost.RunAsync(args, e);
}

app.UseDefaultFiles();
app.UseStaticFiles();
app.UseAuthentication();
app.UseRequestGuard();
app.UseAuthorization();
LocalActivity.MapLocalActivity(app);

app.MapGet("/api/health", () => new HealthResponse("STLA-TDM", AppInfo.Version)).AllowAnonymous();
app.MapIdentity();
app.MapWorkspace();
app.MapTeam();
app.MapSync();
app.MapCatalog();
app.MapExperiments();
app.MapOverview();
app.MapGet("/api/cache", (CacheBudget cache) => Results.Json(cache.Report()));
app.MapUploads();
app.MapSearch();
app.MapGet("/api/diagnostics/download", (StorageContext storage) =>
    Results.File(StlaTdm.Api.Storage.Logging.DiagnosticBundle.Create(storage.Paths.Logs), "application/zip", "STLA-TDM-diagnostics.zip"))
    .RequireAuthorization();
app.Map("/api/{**path}", () => ApiResults.Error(StatusCodes.Status404NotFound, ErrorCodes.NotFound, "API endpoint not found.")).AllowAnonymous();
app.MapFallbackToFile("index.html").AllowAnonymous();

app.Lifetime.ApplicationStarted.Register(() =>
{
    var openBrowser = app.Configuration.GetValue("Launch:OpenBrowser", false);
    if (OperatingSystem.IsWindows() && app.Configuration.GetValue("Launch:CreateDesktopShortcut", openBrowser))
    {
        BrowserLauncher.CreateDesktopShortcut(app.Logger);
    }
    if (openBrowser) BrowserLauncher.Open(app.Urls.FirstOrDefault());
});

try
{
    app.Run();
}
catch (IOException e) when (e.Message.Contains("address already in use", StringComparison.OrdinalIgnoreCase))
{
    const string message = "[port-in-use] Another program is using the STLA-TDM port. Close that program and try again.\n其他程序正在使用 STLA-TDM 的端口。请关闭该程序后重试。";
    if (app.Configuration.GetValue("Launch:OpenBrowser", false)) BrowserLauncher.ShowStartupMessage(message);
    else Console.Error.WriteLine(message);
    return 3;
}
return 0;

public partial class Program;
