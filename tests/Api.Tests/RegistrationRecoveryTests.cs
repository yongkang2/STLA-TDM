using System.Net;
using System.Net.Http.Json;
using System.Text;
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

    // A computer whose program can be closed and started again on the same profile.
    private async Task<(ApiFactory Factory, TestBrowser Browser, string Username, TempDirectory Profile)> JoinRestartableAsync(Computer admin, string name)
    {
        var profile = new TempDirectory();
        var username = "u" + Guid.NewGuid().ToString("N")[..10];
        var factory = new ApiFactory(profile);
        var browser = new TestBrowser(factory);
        await browser.RegisterAsync(username, displayName: name);
        await browser.LoginAsync(username);
        Assert.Equal(HttpStatusCode.OK, (await browser.PutAsync("/api/workspace", new { sharedPath = _share.Path })).StatusCode);
        await browser.PostAsync("/api/team/join");
        await admin.ApproveAsync((await admin.RequestsAsync()).Single(r => r.DisplayName == name));
        return (factory, browser, username, profile);
    }

    [Fact]
    public async Task Offline_work_for_a_colleague_with_empty_optional_fields_survives_restarting_the_program_and_publishes_once()
    {
        var c = await SetupAsync();
        var (first, firstBrowser, username, profile) = await JoinRestartableAsync(c.Admin, "Rita Restart");
        using var _ = profile;
        var me = (await (await firstBrowser.GetAsync("/api/team")).Content.ReadFromJsonAsync<TeamStatusResponse>(Json))!.MemberId!;
        string recordId;
        string accountId;
        using (first)
        {
            await firstBrowser.GetAsync($"/api/projects/{c.ProjectId}/experiments");
            Disconnect();
            var created = await firstBrowser.PostAsync($"/api/projects/{c.ProjectId}/experiments",
                new { opId = Op(), fields = new { name = "Charge", vin = "7", executorId = c.ColleagueId } });
            Assert.Equal(HttpStatusCode.Created, created.StatusCode);
            recordId = (await created.Content.ReadFromJsonAsync<ExperimentView>(Json))!.Id;
            var corrected = await firstBrowser.PutAsync($"/api/projects/{c.ProjectId}/experiments/{recordId}",
                new { opId = Op(), baseVersion = 0, fields = new { name = "Charge", vin = "7", executorId = c.ColleagueId, comment = "after restart check" } });
            Assert.Equal(HttpStatusCode.OK, corrected.StatusCode);
            accountId = (await firstBrowser.RefreshSessionAsync()).Account!.Id;
        }

        Reconnect();
        using var second = new ApiFactory(profile);
        var again = new TestBrowser(second);
        await again.LoginAsync(username);
        var waiting = Assert.Single((await (await again.GetAsync($"/api/projects/{c.ProjectId}/experiments")).Content.ReadFromJsonAsync<ExperimentList>(Json))!.Items);
        Assert.Equal((recordId, "pending", "after restart check"), (waiting.Id, waiting.SyncState, waiting.Comment));
        await second.Services.GetRequiredService<SyncEngine>().RunAsync();
        await second.Services.GetRequiredService<SyncEngine>().RunAsync();

        var published = Assert.Single(await LedgerAsync(c.Colleague, c));
        Assert.Equal((recordId, me, c.ColleagueId, "", null, "after restart check", 1), (published.Id, published.RegisteredBy, published.ExecutorId, published.TestDate, published.BatteryConfig, published.Comment, published.Version));
        Assert.Empty(second.Services.GetRequiredService<OutboxStore>().List(accountId, OutboxStatus.Pending, OutboxStatus.Conflict, OutboxStatus.Blocked));
        Assert.Equal(["registered"], (await HistoryAsync(c.Colleague, c, recordId)).Select(h => h.Kind).ToArray());
    }

    [Fact]
    public async Task A_publish_whose_outcome_was_uncertain_is_retried_without_adding_a_second_record_or_history_entry()
    {
        var c = await SetupAsync();
        var record = await PublishedRecordAsync(c.Engineer, c);
        (await EditAsync(c.Engineer, c, record.Id, 1, new { name = "Cold start", vin = "A1", comment = "once" })).EnsureSuccessStatusCode();
        var published = Outbox(c.Engineer).List(c.Engineer.AccountId, OutboxStatus.Published);
        Assert.Equal(2, published.Count);

        // Inject lost local receipts directly. Normal transitions cannot reopen a published row.
        using (var db = c.Engineer.Services.GetRequiredService<StlaTdm.Api.Storage.StorageContext>().Database.OpenConnection())
        using (var fault = db.CreateCommand())
        {
            fault.CommandText = "UPDATE outbox SET status='pending', receipt_seq=NULL WHERE account_id=$id AND status='published'";
            fault.Parameters.AddWithValue("$id", c.Engineer.AccountId);
            Assert.Equal(2, fault.ExecuteNonQuery());
        }
        await SyncAsync(c.Engineer);
        await SyncAsync(c.Engineer);

        var ledger = await LedgerAsync(c.Colleague, c);
        Assert.Equal((record.Id, 2, "once"), (Assert.Single(ledger).Id, ledger[0].Version, ledger[0].Comment));
        Assert.Equal(["registered", "edited"], (await HistoryAsync(c.Colleague, c, record.Id)).Select(h => h.Kind).ToArray());
        Assert.Empty(Outbox(c.Engineer).List(c.Engineer.AccountId, OutboxStatus.Pending));
    }

    [Fact]
    public async Task Drafts_queued_before_the_ledger_change_keep_their_operation_and_record_ids_and_unsafe_ones_are_set_aside_not_converted()
    {
        var c = await SetupAsync();
        var category = (await (await c.Admin.Browser.PostAsync($"/api/projects/{c.ProjectId}/categories", new { opId = Op(), name = "winter" })).Content.ReadFromJsonAsync<NodeView>(Json))!;
        var record = await PublishedRecordAsync(c.Colleague, c, "Colleague run");
        var outbox = Outbox(c.Engineer);
        var createOp = Op();
        var createId = Guid.ParseExact(createOp, "N").ToString("D");
        var createPayload = ChangeStore.Serialize(new
        {
            id = createId, categoryId = category.Id, registeredBy = c.EngineerId,
            fields = new { name = "Legacy test", testDate = "2026-03-11", vin = "LVSHCAMB1CE054249", vehicleModel = "BYD Han", executorId = c.EngineerId },
        });
        outbox.Enqueue(new Draft(Op(), c.Engineer.AccountId, createId, "experiment", createPayload),
            new OutboxOperation(createOp, c.Engineer.AccountId, c.EngineerId, c.ProjectId, ExperimentActions.Create, createId, 0, createPayload, OutboxStatus.Pending, 0, null, null, DateTimeOffset.UtcNow));
        var judgeOp = Op();
        var judgePayload = ChangeStore.Serialize(new { id = record.Id, baseVersion = 1, validity = "valid" });
        outbox.Enqueue(null, new OutboxOperation(judgeOp, c.Engineer.AccountId, c.EngineerId, c.ProjectId, ExperimentActions.Validity, record.Id, 1, judgePayload, OutboxStatus.Pending, 0, null, null, DateTimeOffset.UtcNow));

        var result = await c.Engineer.Services.GetRequiredService<SyncEngine>().RunAsync();

        Assert.Equal((1, 1), (result.Published, result.Conflicts));
        var migrated = Assert.Single(outbox.List(c.Engineer.AccountId, OutboxStatus.Published), o => o.OpId == createOp);
        Assert.Equal(createPayload, migrated.Payload);
        var seen = Assert.Single(await LedgerAsync(c.Colleague, c), e => e.Id == createId);
        Assert.Equal((category.Id, c.EngineerId, "Legacy test"), (seen.CategoryId, seen.RegisteredBy, seen.Name));
        var kept = Assert.Single(outbox.List(c.Engineer.AccountId, OutboxStatus.Conflict));
        Assert.Equal((judgeOp, ErrorCodes.Forbidden), (kept.OpId, kept.LastErrorCode));
        Assert.Equal(Validities.Pending, (await ViewAsync(c.Colleague, c, record.Id)).Validity);
    }

    [Fact]
    public async Task Originals_can_only_be_added_once_the_offline_registration_is_published_and_a_failed_item_is_resent_under_its_own_identity()
    {
        var c = await SetupAsync();
        await LedgerAsync(c.Engineer, c);
        Disconnect();
        var saved = await RegisterAsync(c.Engineer, c, new { name = "Cold start", vin = "A1", executorId = c.ColleagueId });
        var early = await c.Engineer.Browser.PostAsync("/api/uploads", new { projectId = c.ProjectId, experimentId = saved.Id, name = "early.7z", kind = "file" });
        Reconnect();
        await SyncAsync(c.Engineer);

        var first = Encoding.UTF8.GetBytes("first original");
        var second = Encoding.UTF8.GetBytes("second original, resent");
        var firstId = await BeginAsync(c.Engineer, c, saved.Id, "first.7z");
        (await Put(c.Engineer, firstId, first)).EnsureSuccessStatusCode();
        var secondId = await BeginAsync(c.Colleague, c, saved.Id, "second.7z");
        var failed = await Complete(c.Colleague, secondId, second.Length + 5);
        (await Put(c.Colleague, secondId, second)).EnsureSuccessStatusCode();
        (await Complete(c.Engineer, firstId, first.Length)).EnsureSuccessStatusCode();
        (await Complete(c.Colleague, secondId, second.Length)).EnsureSuccessStatusCode();

        Assert.Equal(HttpStatusCode.Conflict, early.StatusCode);
        Assert.False(failed.IsSuccessStatusCode);
        var items = (await (await c.Admin.Browser.GetAsync($"/api/projects/{c.ProjectId}/experiments/{saved.Id}/uploads")).Content.ReadFromJsonAsync<List<UploadItemView>>(Json))!;
        Assert.Equal([firstId, secondId], items.Select(i => i.ItemId).ToArray());
        Assert.Equal(["Engineer Eve", "Colleague Cal"], items.Select(i => i.UploadedByName).ToArray());
        Assert.Equal(second, await (await c.Admin.Browser.GetAsync($"/api/projects/{c.ProjectId}/uploads/{secondId}/download")).Content.ReadAsByteArrayAsync());
        var record = await ViewAsync(c.Admin, c, saved.Id);
        Assert.Equal((c.ColleagueId, c.EngineerId, 2), (record.ExecutorId, record.RegisteredBy, record.AttachmentCount));
        Assert.Equal(["registered", "uploaded", "uploaded"], (await HistoryAsync(c.Admin, c, saved.Id)).Select(h => h.Kind).ToArray());
    }

    private static async Task<string> BeginAsync(Computer by, Ctx c, string recordId, string name)
    {
        var response = await by.Browser.PostAsync("/api/uploads", new { projectId = c.ProjectId, experimentId = recordId, name, kind = "file" });
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("itemId").GetString()!;
    }

    private static Task<HttpResponseMessage> Put(Computer by, string itemId, byte[] data) =>
        by.Browser.PutContentAsync($"/api/uploads/{itemId}/files", new ByteArrayContent(data));

    private static Task<HttpResponseMessage> Complete(Computer by, string itemId, long size) =>
        by.Browser.PostAsync($"/api/uploads/{itemId}/complete", new { entries = new[] { new { path = "", kind = "file", size } } });
    [Fact]
    public async Task A_correction_made_while_the_engine_is_publishing_waits_for_it_and_is_then_queued_as_an_edit_instead_of_being_lost()
    {
        var c = await SetupAsync();
        await LedgerAsync(c.Engineer, c);
        Disconnect();
        var saved = await RegisterAsync(c.Engineer, c, new { name = "Cold start", vin = "a1" });
        var outbox = Outbox(c.Engineer);
        var create = Assert.Single(outbox.List(c.Engineer.AccountId, OutboxStatus.Pending));

        Task<HttpResponseMessage>? correction = null;
        c.Engineer.Services.GetRequiredService<SyncEngine>().AfterPublishedAsync = async _ =>
        {
            correction = EditAsync(c.Engineer, c, saved.Id, 0, new { name = "Cold start", vin = "A2" });
            await Task.Delay(300);
            Assert.False(correction.IsCompleted);
        };
        Reconnect();
        await SyncAsync(c.Engineer);
        Assert.Equal(HttpStatusCode.OK, (await correction!).StatusCode);
        await SyncAsync(c.Engineer);
        var published = Assert.Single(await LedgerAsync(c.Colleague, c));
        Assert.Equal(("A2", 2), (published.Vin, published.Version));
        Assert.Equal(["registered", "edited"], (await HistoryAsync(c.Colleague, c, saved.Id)).Select(h => h.Kind).ToArray());
    }

    [Fact]
    public async Task A_version_zero_correction_racing_publication_keeps_a_colleague_edit_and_retains_the_conflicting_input()
    {
        var c = await SetupAsync();
        await LedgerAsync(c.Engineer, c);
        Disconnect();
        var saved = await RegisterAsync(c.Engineer, c, new { name = "Cold start", vin = "A1" });
        Task<HttpResponseMessage>? correction = null;
        c.Engineer.Services.GetRequiredService<SyncEngine>().AfterPublishedAsync = async operation =>
        {
            if (operation.Action != ExperimentActions.Create) return;
            (await EditAsync(c.Colleague, c, saved.Id, 1, new { name = "Cold start", vin = "A1", comment = "theirs" })).EnsureSuccessStatusCode();
            correction = EditAsync(c.Engineer, c, saved.Id, 0, new { name = "Cold start", vin = "A2", comment = "" });
            await Task.Delay(300);
            Assert.False(correction.IsCompleted);
        };
        Reconnect();
        await SyncAsync(c.Engineer);
        var response = await correction!;
        Assert.True(response.StatusCode is HttpStatusCode.Conflict or HttpStatusCode.OK);
        await SyncAsync(c.Engineer);
        var mine = await ViewAsync(c.Engineer, c, saved.Id);
        Assert.Equal(("conflict", ErrorCodes.VersionConflict), (mine.SyncState, mine.SyncError));
        var published = await ViewAsync(c.Colleague, c, saved.Id);
        Assert.Equal(("A1", "theirs", 2), (published.Vin, published.Comment, published.Version));
        var kept = Assert.Single(Outbox(c.Engineer).List(c.Engineer.AccountId, OutboxStatus.Conflict));
        Assert.Contains("A2", kept.Payload);
        Assert.Equal(["registered", "edited"], (await HistoryAsync(c.Colleague, c, saved.Id)).Select(h => h.Kind).ToArray());
    }
}
