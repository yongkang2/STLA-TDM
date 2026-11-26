using System.Net.Http.Json;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using StlaTdm.Api;
using StlaTdm.Api.Storage;

namespace StlaTdm.Api.Tests;

public class HealthTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    [Fact]
    public async Task Health_returns_product_and_version()
    {
        var response = await factory.CreateClient().GetFromJsonAsync<HealthResponse>("/api/health");

        Assert.Equal("STLA-TDM", response?.Product);
        Assert.Equal(AppInfo.Version, response?.Version);
    }

    [Fact]
    public async Task Unknown_api_path_returns_a_json_error_not_the_page()
    {
        var response = await factory.CreateClient().GetAsync("/api/nope");

        Assert.Equal(System.Net.HttpStatusCode.NotFound, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<ApiErrorBody>();
        Assert.Equal(ErrorCodes.NotFound, body?.Code);
    }

    [Fact]
    public void Kestrel_listens_on_loopback_only()
    {
        var config = factory.Services.GetRequiredService<IConfiguration>();

        Assert.StartsWith("http://127.0.0.1:", config["Kestrel:Endpoints:Http:Url"]);
    }

    [Fact]
    public void Startup_opens_storage_under_the_configured_profile()
    {
        var storage = factory.Services.GetRequiredService<StorageContext>();

        Assert.True(File.Exists(storage.Paths.StateDatabase));
        Assert.True(File.Exists(storage.Paths.ProfileFile));
    }
}
