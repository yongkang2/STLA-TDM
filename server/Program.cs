using StlaTdm.Api;

var builder = WebApplication.CreateBuilder(args);
var app = builder.Build();

app.UseDefaultFiles();
app.UseStaticFiles();

app.MapGet("/api/health", () => new HealthResponse("STLA-TDM", AppInfo.Version));
app.MapFallbackToFile("index.html");

app.Run();

public partial class Program;
