using StlaTdm.Api;
using StlaTdm.Api.Storage;
using StlaTdm.Api.Storage.Logging;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton(sp => StorageContext.Open(StorageOptions.From(sp.GetRequiredService<IConfiguration>())));
var app = builder.Build();

try
{
    var storage = app.Services.GetRequiredService<StorageContext>();
    app.Services.GetRequiredService<ILoggerFactory>().AddProvider(new RotatingFileLoggerProvider(storage.Paths.Logs));
}
catch (StorageStartupException e)
{
    Console.Error.WriteLine($"[{e.Code}] {e.Message}");
    return 2;
}

app.UseDefaultFiles();
app.UseStaticFiles();

app.MapGet("/api/health", () => new HealthResponse("STLA-TDM", AppInfo.Version));
app.Map("/api/{**path}", () => Results.Json(new ApiErrorBody(ErrorCodes.NotFound, "API endpoint not found."), statusCode: StatusCodes.Status404NotFound));
app.MapFallbackToFile("index.html");

app.Run();
return 0;

public partial class Program;
