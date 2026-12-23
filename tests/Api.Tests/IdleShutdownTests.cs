using System.Net;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using StlaTdm.Api;

namespace StlaTdm.Api.Tests;

public class IdleShutdownTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    [Fact]
    public void Options_default_to_three_minutes_when_browser_launch_is_enabled()
    {
        var desktop = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?> { ["Launch:OpenBrowser"] = "true" })
            .Build();
        var headless = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?> { ["Launch:OpenBrowser"] = "false" })
            .Build();
        var disabled = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Launch:OpenBrowser"] = "true",
                ["Launch:IdleShutdownMinutes"] = "0",
            })
            .Build();

        var desktopOptions = IdleShutdownOptions.From(desktop);
        Assert.True(desktopOptions.Enabled);
        Assert.Equal(TimeSpan.FromMinutes(3), desktopOptions.GracePeriod);

        Assert.False(IdleShutdownOptions.From(headless).Enabled);
        Assert.False(IdleShutdownOptions.From(disabled).Enabled);
    }

    [Fact]
    public void Monitor_waits_for_grace_period_and_resets_on_client_or_request_activity()
    {
        var time = new MutableTimeProvider();
        var options = new IdleShutdownOptions(true, TimeSpan.FromMinutes(3), TimeSpan.FromMinutes(10), TimeSpan.FromSeconds(5));
        var monitor = new IdleShutdownMonitor(options, time);

        // Connected browser tab keeps service active indefinitely.
        var client = monitor.TrackClient();
        time.Advance(TimeSpan.FromMinutes(20));
        Assert.False(monitor.Evaluate(hasActiveBackgroundWork: false));
        Assert.Equal(IdleShutdownPhase.Active, monitor.Snapshot().Phase);

        // Closing the last tab starts the 3-minute grace countdown.
        client.Dispose();
        Assert.Equal(IdleShutdownPhase.IdleCountdown, monitor.Snapshot().Phase);

        time.Advance(TimeSpan.FromMinutes(2) + TimeSpan.FromSeconds(59));
        Assert.False(monitor.Evaluate(hasActiveBackgroundWork: false));

        // An in-flight API request resets the countdown when it finishes.
        using (monitor.TrackRequest())
        {
            time.Advance(TimeSpan.FromMinutes(5));
            Assert.False(monitor.Evaluate(hasActiveBackgroundWork: false));
            Assert.Equal(IdleShutdownPhase.Active, monitor.Snapshot().Phase);
        }

        time.Advance(TimeSpan.FromMinutes(2));
        Assert.False(monitor.Evaluate(hasActiveBackgroundWork: false));

        time.Advance(TimeSpan.FromMinutes(1));
        Assert.True(monitor.Evaluate(hasActiveBackgroundWork: false));
        Assert.Equal(IdleShutdownPhase.Stopping, monitor.Snapshot().Phase);
    }

    [Fact]
    public void Monitor_defers_shutdown_while_background_work_is_active_up_to_drain_timeout()
    {
        var time = new MutableTimeProvider();
        var options = new IdleShutdownOptions(true, TimeSpan.FromMinutes(3), TimeSpan.FromMinutes(10), TimeSpan.FromSeconds(5));
        var monitor = new IdleShutdownMonitor(options, time);

        time.Advance(TimeSpan.FromMinutes(3));
        Assert.False(monitor.Evaluate(hasActiveBackgroundWork: true));
        Assert.Equal(IdleShutdownPhase.WaitingForWork, monitor.Snapshot().Phase);
        Assert.Contains("同步", monitor.FormatTrayStatus());

        // Still within the 10-minute drain ceiling.
        time.Advance(TimeSpan.FromMinutes(9));
        Assert.False(monitor.Evaluate(hasActiveBackgroundWork: true));

        // Once work finishes, shutdown triggers immediately.
        Assert.True(monitor.Evaluate(hasActiveBackgroundWork: false));
        Assert.Equal(IdleShutdownPhase.Stopping, monitor.Snapshot().Phase);
    }

    [Fact]
    public void Monitor_stops_after_drain_timeout_even_if_background_work_stays_stuck()
    {
        var time = new MutableTimeProvider();
        var options = new IdleShutdownOptions(true, TimeSpan.FromMinutes(3), TimeSpan.FromMinutes(10), TimeSpan.FromSeconds(5));
        var monitor = new IdleShutdownMonitor(options, time);

        time.Advance(TimeSpan.FromMinutes(3));
        Assert.False(monitor.Evaluate(hasActiveBackgroundWork: true));

        time.Advance(TimeSpan.FromMinutes(10));
        Assert.True(monitor.Evaluate(hasActiveBackgroundWork: true));
    }

    [Fact]
    public async Task Lifecycle_stream_tracks_connected_client_and_releases_on_disconnect()
    {
        var monitor = factory.Services.GetRequiredService<IdleShutdownMonitor>();
        var before = monitor.Snapshot().ActiveClients;

        using var client = factory.CreateClient();
        using var cts = new CancellationTokenSource();
        using var request = new HttpRequestMessage(HttpMethod.Get, "/api/lifecycle/stream");
        using var response = await client.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, cts.Token);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("text/event-stream", response.Content.Headers.ContentType?.MediaType);

        await using var stream = await response.Content.ReadAsStreamAsync(cts.Token);
        using var reader = new StreamReader(stream);
        var line = await reader.ReadLineAsync(cts.Token);
        Assert.Equal(": connected", line);
        Assert.Equal(before + 1, monitor.Snapshot().ActiveClients);

        cts.Cancel();
        response.Dispose();

        // Wait briefly for the server-side request abort to dispose the client lease.
        var deadline = DateTime.UtcNow.AddSeconds(3);
        while (monitor.Snapshot().ActiveClients > before && DateTime.UtcNow < deadline)
        {
            await Task.Delay(25);
        }
        Assert.Equal(before, monitor.Snapshot().ActiveClients);
    }
}
