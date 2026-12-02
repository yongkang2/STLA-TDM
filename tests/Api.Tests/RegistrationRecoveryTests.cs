using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using StlaTdm.Api.Features.Catalog;
using StlaTdm.Api.Features.Experiments;
using StlaTdm.Api.Features.Sync;
using StlaTdm.Api.Features.Team;
using StlaTdm.Api.Features.Uploads;
using StlaTdm.Api.Storage.SharedFolder;

namespace StlaTdm.Api.Tests;

// Direct project registrations and their originals across disconnects, restarts and upgrades, through the real API and shared folder.
public class RegistrationRecoveryTests : IDisposable
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    private readonly TempDirectory _share = new();
    private readonly List<Computer> _computers = [];

    private sealed record Ctx(Computer Admin, Computer Engineer, Computer Colleague, string ProjectId, string EngineerId, string ColleagueId);

    private static string Op() => Guid.NewGuid().ToString("N");

    private async Task<Ctx> SetupAsync()
    {
        var admin = await Computer.StartAsync("Admin Ada", _share.Path);
        _computers.Add(admin);
        await admin.CreateTeamAsync();
        var engineer = await JoinAsync("Engineer Eve", admin);
        var colleague = await JoinAsync("Colleague Cal", admin);
        var project = (await (await admin.Browser.PostAsync("/api/projects", new { opId = Op(), name = "STLA_m" })).Content.ReadFromJsonAsync<ProjectView>(Json))!;
        return new Ctx(admin, engineer, colleague, project.Id, (await engineer.StatusAsync()).MemberId!, (await colleague.StatusAsync()).MemberId!);
    }

    private async Task<Computer> JoinAsync(string name, Computer admin)
    {
        var computer = await Computer.StartAsync(name, _share.Path);
        _computers.Add(computer);
        await computer.JoinAsync();
        await admin.ApproveAsync((await admin.RequestsAsync()).Single(r => r.DisplayName == name));
        return computer;
    }

    private string Hidden => _share.Path + "-offline";

    private void Disconnect() => Directory.Move(_share.Path, Hidden);

    private void Reconnect() => Directory.Move(Hidden, _share.Path);

    private static async Task<ExperimentView> RegisterAsync(Computer by, Ctx c, object fields, string? opId = null)
    {
        var response = await by.Browser.PostAsync($"/api/projects/{c.ProjectId}/experiments", new { opId = opId ?? Op(), fields });
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<ExperimentView>(Json))!;
    }

    private static Task<HttpResponseMessage> EditAsync(Computer by, Ctx c, string id, int baseVersion, object fields) =>
        by.Browser.PutAsync($"/api/projects/{c.ProjectId}/experiments/{id}", new { opId = Op(), baseVersion, fields });

    private static async Task<List<ExperimentView>> LedgerAsync(Computer by, Ctx c) =>
        (await (await by.Browser.GetAsync($"/api/projects/{c.ProjectId}/experiments")).Content.ReadFromJsonAsync<ExperimentList>(Json))!.Items;

    private static async Task<ExperimentView> ViewAsync(Computer by, Ctx c, string id) =>
        (await (await by.Browser.GetAsync($"/api/projects/{c.ProjectId}/experiments/{id}")).Content.ReadFromJsonAsync<ExperimentView>(Json))!;

    private static async Task<List<ExperimentHistoryEntry>> HistoryAsync(Computer by, Ctx c, string id) =>
        (await (await by.Browser.GetAsync($"/api/projects/{c.ProjectId}/experiments/{id}/history")).Content.ReadFromJsonAsync<List<ExperimentHistoryEntry>>(Json))!;

    private static Task SyncAsync(Computer by) => by.Services.GetRequiredService<SyncEngine>().RunAsync();

    private static OutboxStore Outbox(Computer by) => by.Services.GetRequiredService<OutboxStore>();

    public void Dispose()
    {
        foreach (var computer in _computers) computer.Dispose();
        _share.Dispose();
        if (Directory.Exists(Hidden)) Directory.Delete(Hidden, recursive: true);
    }

    [Fact]
    public async Task A_registration_still_waiting_to_sync_can_be_corrected_and_publishes_once_with_the_corrected_values()
    {
        var c = await SetupAsync();
        await LedgerAsync(c.Engineer, c);
        Disconnect();
        var saved = await RegisterAsync(c.Engineer, c, new { name = "Cold start", vin = "a1" });

        var corrected = await EditAsync(c.Engineer, c, saved.Id, 0, new { name = "Cold start", vin = "A2", executorId = c.ColleagueId, comment = "fixed typo" });
        var waiting = await LedgerAsync(c.Engineer, c);
        Reconnect();
        await SyncAsync(c.Engineer);
        await SyncAsync(c.Engineer);

        Assert.Equal(HttpStatusCode.OK, corrected.StatusCode);
        Assert.Equal(("A2", "pending"), (Assert.Single(waiting).Vin, waiting[0].SyncState));
        var published = Assert.Single(await LedgerAsync(c.Colleague, c));
        Assert.Equal((saved.Id, "A2", "fixed typo", c.ColleagueId, c.EngineerId, 1), (published.Id, published.Vin, published.Comment, published.ExecutorId, published.RegisteredBy, published.Version));
        Assert.Equal(["registered"], (await HistoryAsync(c.Colleague, c, saved.Id)).Select(h => h.Kind).ToArray());
        Assert.Empty(Outbox(c.Engineer).List(c.Engineer.AccountId, OutboxStatus.Pending, OutboxStatus.Conflict));
    }

    private static async Task<ExperimentView> PublishedRecordAsync(Computer by, Ctx c, string name = "Cold start")
    {
        var record = await RegisterAsync(by, c, new { name, vin = "A1" });
        Assert.Equal(("synced", 1), (record.SyncState, record.Version));
        return record;
    }

    private static Task<HttpResponseMessage> JudgeAsync(Computer by, Ctx c, string id, int baseVersion, string validity) =>
        by.Browser.PostAsync($"/api/projects/{c.ProjectId}/experiments/{id}/validity", new { opId = Op(), baseVersion, validity });

    [Fact]
    public async Task Edits_and_a_judgement_made_offline_show_as_waiting_apply_in_order_and_publish_once_without_conflicting_with_each_other()
    {
        var c = await SetupAsync();
        var record = await PublishedRecordAsync(c.Engineer, c);
        Disconnect();

        Assert.Equal(HttpStatusCode.OK, (await EditAsync(c.Engineer, c, record.Id, 1, new { name = "Cold start", vin = "A1", comment = "one" })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await EditAsync(c.Engineer, c, record.Id, 1, new { name = "Cold start", vin = "A1", comment = "two", batteryConfig = "FIGHTER" })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await JudgeAsync(c.Engineer, c, record.Id, 1, "valid")).StatusCode);
        var waiting = await ViewAsync(c.Engineer, c, record.Id);
        Reconnect();
        await SyncAsync(c.Engineer);
        await SyncAsync(c.Engineer);

        Assert.Equal(("pending", "two", "FIGHTER", "valid", 1), (waiting.SyncState, waiting.Comment, waiting.BatteryConfig, waiting.Validity, waiting.Version));
        var after = await ViewAsync(c.Colleague, c, record.Id);
        Assert.Equal(("synced", "two", "FIGHTER", "valid", 4), (after.SyncState, after.Comment, after.BatteryConfig, after.Validity, after.Version));
        Assert.Equal(["registered", "edited", "edited", "validity"], (await HistoryAsync(c.Colleague, c, record.Id)).Select(h => h.Kind).ToArray());
        Assert.Empty(Outbox(c.Engineer).List(c.Engineer.AccountId, OutboxStatus.Pending, OutboxStatus.Conflict));
        Assert.Equal("synced", (await ViewAsync(c.Engineer, c, record.Id)).SyncState);
    }

    [Fact]
    public async Task An_offline_edit_overtaken_by_a_colleague_is_kept_and_shown_as_needing_attention_while_the_published_record_stays()
    {
        var c = await SetupAsync();
        var record = await PublishedRecordAsync(c.Engineer, c);
        Disconnect();
        await EditAsync(c.Engineer, c, record.Id, 1, new { name = "Cold start", vin = "A1", comment = "mine" });
        Reconnect();
        (await EditAsync(c.Colleague, c, record.Id, 1, new { name = "Cold start", vin = "A1", comment = "theirs" })).EnsureSuccessStatusCode();

        await SyncAsync(c.Engineer);

        var mine = await ViewAsync(c.Engineer, c, record.Id);
        Assert.Equal(("conflict", ErrorCodes.VersionConflict, "theirs", 2), (mine.SyncState, mine.SyncError, mine.Comment, mine.Version));
        var kept = Assert.Single(Outbox(c.Engineer).List(c.Engineer.AccountId, OutboxStatus.Conflict));
        Assert.Contains("mine", kept.Payload);
        Assert.Equal("theirs", (await ViewAsync(c.Colleague, c, record.Id)).Comment);
        Assert.Equal(2, (await HistoryAsync(c.Colleague, c, record.Id)).Count);
    }

    [Fact]
    public async Task Revoked_access_is_reported_as_blocked_but_a_lost_connection_or_a_busy_log_is_only_waiting()
    {
        var c = await SetupAsync();
        var record = await PublishedRecordAsync(c.Engineer, c);
        Disconnect();
        await EditAsync(c.Engineer, c, record.Id, 1, new { name = "Cold start", vin = "A1", comment = "offline" });
        await SyncAsync(c.Engineer);
        var disconnected = await ViewAsync(c.Engineer, c, record.Id);
        Reconnect();
        ExperimentView busy;
        using (new FileStream(Path.Combine(_share.Path, ".stla-tdm", "projects", c.ProjectId, "commits.log"), FileMode.Open, FileAccess.ReadWrite, FileShare.None))
        {
            await SyncAsync(c.Engineer);
        }
        busy = await ViewAsync(c.Engineer, c, record.Id);
        await c.Admin.RevokeAsync(c.Engineer);

        await SyncAsync(c.Engineer);

        Assert.Equal("pending", disconnected.SyncState);
        Assert.NotEqual(ErrorCodes.DeviceNotApproved, disconnected.SyncError);
        Assert.Equal(("pending", ErrorCodes.LockBusy), (busy.SyncState, busy.SyncError));
        var blocked = Assert.Single(Outbox(c.Engineer).List(c.Engineer.AccountId, OutboxStatus.Blocked));
        Assert.Equal((OutboxStatus.Blocked, ErrorCodes.DeviceNotApproved), (blocked.Status, blocked.LastErrorCode));
        Assert.Equal(1, (await (await c.Engineer.Browser.GetAsync("/api/sync")).Content.ReadFromJsonAsync<JsonElement>(Json)).GetProperty("blocked").GetInt32());
        Assert.Equal(TeamStates.Revoked, await c.Engineer.StateAsync());
        Assert.Null((await ViewAsync(c.Colleague, c, record.Id)).Comment);
    }
}
