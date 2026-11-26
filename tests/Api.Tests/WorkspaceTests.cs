using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.Extensions.DependencyInjection;
using StlaTdm.Api.Features.Workspace;
using StlaTdm.Api.Storage;
using StlaTdm.Api.Storage.SharedFolder;

namespace StlaTdm.Api.Tests;

public class WindowsNameRulesTests
{
    [Theory]
    [InlineData("byd01")]
    [InlineData("2026 冬试")]
    [InlineData("a.b.c")]
    [InlineData("data (copy)")]
    public void Accepts_ordinary_names_including_Chinese_and_spaces(string name) =>
        Assert.True(WindowsNameRules.IsValidSegment(name));

    [Theory]
    [InlineData("")]
    [InlineData(" ")]
    [InlineData("trailing ")]
    [InlineData("trailing.")]
    [InlineData("a:b")]
    [InlineData("a|b")]
    [InlineData("what?")]
    [InlineData("star*")]
    [InlineData("back\\slash")]
    [InlineData("CON")]
    [InlineData("com1.txt")]
    [InlineData("Nul")]
    public void Rejects_names_Windows_would_refuse(string name) =>
        Assert.False(WindowsNameRules.IsValidSegment(name));

    [Fact]
    public void Rejects_names_longer_than_a_path_segment_allows() =>
        Assert.False(WindowsNameRules.IsValidSegment(new string('a', 256)));
}

public class SharedPathPolicyTests : IDisposable
{
    private readonly TempDirectory _temp = new();

    private DataPaths Local => new(Path.Combine(_temp.Path, "profile"), Path.Combine(_temp.Path, "profile", "data"));

    public void Dispose() => _temp.Dispose();

    [Theory]
    [InlineData(@"\\server\share\TDM", @"\\server\share\TDM")]
    [InlineData(@"\\server\share\TDM\", @"\\server\share\TDM")]
    [InlineData(@"Z:\Team Data\试验", @"Z:\Team Data\试验")]
    [InlineData(@"  Z:\Team  ", @"Z:\Team")]
    public void Accepts_drive_and_UNC_paths(string input, string expected) =>
        Assert.Equal(expected, SharedPathPolicy.Validate(input, Local));

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData(@"relative\path")]
    [InlineData(@"\server\share")]
    [InlineData(@"\\server")]
    [InlineData(@"\\?\C:\data")]
    [InlineData(@"Z:\bad|name")]
    [InlineData(@"Z:\CON\data")]
    [InlineData(@"Z:\trailing \data")]
    public void Rejects_paths_that_are_not_full_valid_Windows_paths(string? input) =>
        Assert.Throws<SharedPathException>(() => SharedPathPolicy.Validate(input, Local));

    [Fact]
    public void Rejects_this_computers_own_data_directory()
    {
        Assert.Throws<SharedPathException>(() => SharedPathPolicy.Validate(Local.DataDir, Local));
        Assert.Throws<SharedPathException>(() => SharedPathPolicy.Validate(Path.Combine(Local.DataDir, "keys"), Local));
    }
}

public class SharedFolderProbeTests : IDisposable
{
    private readonly TempDirectory _temp = new();

    public void Dispose() => _temp.Dispose();

    [Fact]
    public void Writable_folder_is_connected_and_leaves_no_probe_files_behind()
    {
        var result = SharedFolderProbe.Run(_temp.Path);

        Assert.Equal(SharedFolderState.Connected, result.State);
        var control = Path.Combine(_temp.Path, SharedFolderProbe.ControlDirectoryName);
        Assert.True(Directory.Exists(control));
        Assert.Empty(Directory.GetFileSystemEntries(control));
    }

    [Fact]
    public void Missing_folder_is_disconnected()
    {
        var result = SharedFolderProbe.Run(Path.Combine(_temp.Path, "nope"));

        Assert.Equal(SharedFolderState.Disconnected, result.State);
    }
}

public class SharedFolderMonitorTests
{
    private static readonly TimeSpan Short = TimeSpan.FromMilliseconds(150);

    [Fact]
    public async Task A_check_that_overruns_the_budget_reports_disconnected_and_its_late_result_is_ignored()
    {
        using var release = new ManualResetEventSlim();
        var monitor = new SharedFolderMonitor(
            _ =>
            {
                release.Wait(TimeSpan.FromSeconds(10));
                return new ProbeResult(SharedFolderState.Connected);
            },
            TimeProvider.System,
            Short);

        var status = await monitor.CheckAsync("X:\\share");
        release.Set();
        await Task.Delay(100);

        Assert.Equal(SharedFolderState.Disconnected, status.State);
        Assert.Equal(SharedFolderState.Disconnected, monitor.Current.State);
    }

    [Fact]
    public async Task Concurrent_checks_of_the_same_folder_share_one_probe()
    {
        var calls = 0;
        using var gate = new ManualResetEventSlim();
        var monitor = new SharedFolderMonitor(
            _ =>
            {
                Interlocked.Increment(ref calls);
                gate.Wait(TimeSpan.FromSeconds(5));
                return new ProbeResult(SharedFolderState.Connected);
            },
            TimeProvider.System,
            TimeSpan.FromSeconds(10));

        var first = monitor.CheckAsync("X:\\share");
        var second = monitor.CheckAsync("X:\\share");
        gate.Set();
        await Task.WhenAll(first, second);

        Assert.Equal(1, calls);
        Assert.Equal(SharedFolderState.Connected, monitor.Current.State);
    }

    [Fact]
    public async Task Testing_a_candidate_leaves_the_recorded_status_alone()
    {
        var monitor = new SharedFolderMonitor(
            path => new ProbeResult(path.StartsWith("X:", StringComparison.Ordinal) ? SharedFolderState.Connected : SharedFolderState.Disconnected),
            TimeProvider.System,
            TimeSpan.FromSeconds(5));
        await monitor.CheckAsync("X:\\share");

        var candidate = await monitor.TestAsync("Y:\\other");

        Assert.Equal(SharedFolderState.Disconnected, candidate.State);
        Assert.Equal(SharedFolderState.Connected, monitor.Current.State);
    }

    [Fact]
    public async Task The_last_connected_time_survives_a_later_failure()
    {
        var healthy = true;
        var monitor = new SharedFolderMonitor(
            _ => new ProbeResult(healthy ? SharedFolderState.Connected : SharedFolderState.Disconnected),
            TimeProvider.System,
            TimeSpan.FromSeconds(5));
        var connected = await monitor.CheckAsync("X:\\share");

        healthy = false;
        var failed = await monitor.CheckAsync("X:\\share");

        Assert.Equal(SharedFolderState.Disconnected, failed.State);
        Assert.Equal(connected.LastConnectedAt, failed.LastConnectedAt);
    }
}

public class WorkspaceTests
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter(JsonNamingPolicy.CamelCase) },
    };

    private static async Task<TestBrowser> SignedInAsync(ApiFactory factory, string username = "workspace-user")
    {
        var browser = new TestBrowser(factory);
        await browser.RegisterAsync(username);
        await browser.LoginAsync(username);
        return browser;
    }

    private static async Task<WorkspaceResponse> ReadAsync(HttpResponseMessage response) =>
        (await response.Content.ReadFromJsonAsync<WorkspaceResponse>(Json))!;

    private static async Task<string?> CodeAsync(HttpResponseMessage response) =>
        (await response.Content.ReadFromJsonAsync<ApiErrorBody>())?.Code;

    [Fact]
    public async Task Requires_sign_in()
    {
        using var factory = new ApiFactory();

        var response = await new TestBrowser(factory).GetAsync("/api/workspace");

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task Starts_without_a_shared_folder()
    {
        using var factory = new ApiFactory();
        var browser = await SignedInAsync(factory);

        var workspace = await ReadAsync(await browser.GetAsync("/api/workspace"));

        Assert.False(workspace.Configured);
        Assert.Equal(SharedFolderState.NotConfigured, workspace.State);
    }

    [Fact]
    public async Task Rejects_an_invalid_path_and_an_unreachable_folder_without_saving_either()
    {
        using var factory = new ApiFactory();
        using var share = new TempDirectory();
        var browser = await SignedInAsync(factory);

        var relative = await browser.PutAsync("/api/workspace", new { sharedPath = @"relative\path" });
        var missing = await browser.PutAsync("/api/workspace", new { sharedPath = Path.Combine(share.Path, "missing") });

        Assert.Equal(HttpStatusCode.BadRequest, relative.StatusCode);
        Assert.Equal(ErrorCodes.SharedPathInvalid, await CodeAsync(relative));
        Assert.Equal(HttpStatusCode.Conflict, missing.StatusCode);
        Assert.Equal(ErrorCodes.SharedDisconnected, await CodeAsync(missing));
        var workspace = await ReadAsync(await browser.GetAsync("/api/workspace"));
        Assert.False(workspace.Configured);
    }

    [Fact]
    public async Task Rejects_the_local_data_directory_as_the_shared_folder()
    {
        using var factory = new ApiFactory();
        var browser = await SignedInAsync(factory);
        var dataDir = factory.Services.GetRequiredService<StorageContext>().Paths.DataDir;

        var response = await browser.PutAsync("/api/workspace", new { sharedPath = dataDir });

        Assert.Equal(ErrorCodes.SharedPathInvalid, await CodeAsync(response));
    }

    [Fact]
    public async Task Saves_a_reachable_folder_and_keeps_it_after_the_program_restarts()
    {
        using var profile = new TempDirectory();
        using var share = new TempDirectory();
        using (var first = new ApiFactory(profile))
        {
            var browser = await SignedInAsync(first);

            var saved = await ReadAsync(await browser.PutAsync("/api/workspace", new { sharedPath = share.Path }));

            Assert.True(saved.Configured);
            Assert.Equal(SharedFolderState.Connected, saved.State);
            Assert.Equal(share.Path, saved.SharedPath);
        }

        using var second = new ApiFactory(profile);
        var again = new TestBrowser(second);
        await again.LoginAsync("workspace-user");

        var workspace = await ReadAsync(await again.GetAsync("/api/workspace"));

        Assert.Equal(share.Path, workspace.SharedPath);
        Assert.NotEqual(SharedFolderState.NotConfigured, workspace.State);
    }

    [Fact]
    public async Task Check_now_notices_the_folder_disappearing_and_returning()
    {
        using var factory = new ApiFactory();
        var share = new TempDirectory();
        var browser = await SignedInAsync(factory);
        await browser.PutAsync("/api/workspace", new { sharedPath = share.Path });

        Directory.Delete(share.Path, recursive: true);
        var lost = await ReadAsync(await browser.PostAsync("/api/workspace/check"));
        Directory.CreateDirectory(share.Path);
        var back = await ReadAsync(await browser.PostAsync("/api/workspace/check"));
        share.Dispose();

        Assert.Equal(SharedFolderState.Disconnected, lost.State);
        Assert.NotNull(lost.LastConnectedAt);
        Assert.Equal(SharedFolderState.Connected, back.State);
    }
}
