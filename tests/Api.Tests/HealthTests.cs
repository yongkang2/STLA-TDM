using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using StlaTdm.Api;

namespace StlaTdm.Api.Tests;

public class HealthTests(WebApplicationFactory<Program> factory) : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task Health_returns_product_and_version()
    {
        var response = await factory.CreateClient().GetFromJsonAsync<HealthResponse>("/api/health");

        Assert.Equal("STLA-TDM", response?.Product);
        Assert.Equal(AppInfo.Version, response?.Version);
    }

    [Fact]
    public void Kestrel_listens_on_loopback_only()
    {
        var config = factory.Services.GetRequiredService<IConfiguration>();

        Assert.StartsWith("http://127.0.0.1:", config["Kestrel:Endpoints:Http:Url"]);
    }
}
