using StlaTdm.Api;
using StlaTdm.Api.Features.Identity;
using StlaTdm.Api.Storage;
using StlaTdm.Api.Storage.Logging;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton(sp => StorageContext.Open(StorageOptions.From(sp.GetRequiredService<IConfiguration>())));
builder.Services.AddIdentityFeature();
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
app.UseAuthentication();
app.UseRequestGuard();
app.UseAuthorization();

app.MapGet("/api/health", () => new HealthResponse("STLA-TDM", AppInfo.Version)).AllowAnonymous();
app.MapIdentity();
app.Map("/api/{**path}", () => ApiResults.Error(StatusCodes.Status404NotFound, ErrorCodes.NotFound, "API endpoint not found.")).AllowAnonymous();
app.MapFallbackToFile("index.html").AllowAnonymous();

app.Run();
return 0;

public partial class Program;
