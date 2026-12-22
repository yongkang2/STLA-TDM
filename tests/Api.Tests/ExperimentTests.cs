using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using StlaTdm.Api.Features.Catalog;
using StlaTdm.Api.Features.Experiments;
using StlaTdm.Api.Features.Sync;
using StlaTdm.Api.Features.Team;
using StlaTdm.Api.Storage.SharedFolder;

namespace StlaTdm.Api.Tests;

public class ExperimentTests : IDisposable
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    private readonly TempDirectory _share = new();
    private readonly List<Computer> _computers = [];

    private async Task<Computer> JoinedAsync(string name, Computer? admin)
    {
        var computer = await Computer.StartAsync(name, _share.Path);
        _computers.Add(computer);
        if (admin is null)
        {
            await computer.CreateTeamAsync();
        }
        else
        {
            await computer.JoinAsync();
            await admin.ApproveAsync((await admin.RequestsAsync()).Single(r => r.DisplayName == name));
        }
        return computer;
    }

    private sealed record Setup(Computer Admin, Computer Engineer, Computer Other, string ProjectId, string CategoryId, string AdminId, string EngineerId, string OtherId);

    private async Task<Setup> SetupAsync()
    {
        var admin = await JoinedAsync("Admin Ada", null);
        var engineer = await JoinedAsync("Engineer Eve", admin);
        var other = await JoinedAsync("Other Olga", admin);
        var project = await (await admin.Browser.PostAsync("/api/projects", new { opId = Op(), name = "byd01" })).Content.ReadFromJsonAsync<ProjectView>(Json);
        var category = await (await admin.Browser.PostAsync($"/api/projects/{project!.Id}/categories", new { opId = Op(), name = "winter" })).Content.ReadFromJsonAsync<NodeView>(Json);
        return new Setup(admin, engineer, other, project.Id, category!.Id,
            (await admin.StatusAsync()).MemberId!, (await engineer.StatusAsync()).MemberId!, (await other.StatusAsync()).MemberId!);
    }

    private static string Op() => Guid.NewGuid().ToString("N");

    private static object Fields(string executorId, string name = "Cold start", string date = "2026-03-11", string vin = "LVSHCAMB1CE054249", string? comment = null) =>
        new { name, testDate = date, vin, vehicleModel = "BYD Han", executorId, comment };

    private static Task<HttpResponseMessage> Register(Computer by, Setup s, object fields, string? opId = null) =>
        by.Browser.PostAsync($"/api/projects/{s.ProjectId}/experiments", new { opId = opId ?? Op(), categoryId = s.CategoryId, fields });

    private static async Task<ExperimentView> Created(HttpResponseMessage response)
    {
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<ExperimentView>(Json))!;
    }

    private static async Task<ExperimentList> ListAsync(Computer by, Setup s) =>
        (await (await by.Browser.GetAsync($"/api/projects/{s.ProjectId}/experiments?categoryId={s.CategoryId}")).Content.ReadFromJsonAsync<ExperimentList>(Json))!;

    private static async Task<string?> CodeAsync(HttpResponseMessage response) => (await response.Content.ReadFromJsonAsync<ApiErrorBody>())?.Code;


    public void Dispose()
    {
        foreach (var computer in _computers)
        {
            computer.Dispose();
        }
        _share.Dispose();
    }

    [Fact]
    public async Task Battery_suggestions_are_project_scoped_distinct_and_limited_to_five_recent_values()
    {
        var s = await SetupAsync();
        var other = await (await s.Admin.Browser.PostAsync("/api/projects", new { opId = Op(), name = "other" })).Content.ReadFromJsonAsync<ProjectView>(Json);
        for (var i = 0; i < 7; i++)
            await Created(await Register(s.Engineer, s, new { name = "Battery test", vin = "A" + i, testDate = "2026-12-11", executorId = s.EngineerId, batteryConfig = "Pack " + i }));
        await Created(await Register(s.Engineer, s, new { name = "Repeat", vin = "B", batteryConfig = "Pack 6" }));
        var values = await (await s.Admin.Browser.GetAsync($"/api/projects/{s.ProjectId}/experiments/battery-options")).Content.ReadFromJsonAsync<string[]>(Json);
        Assert.Equal(new[] { "Pack 6", "Pack 5", "Pack 4", "Pack 3", "Pack 2" }, values);
        var empty = await (await s.Admin.Browser.GetAsync($"/api/projects/{other!.Id}/experiments/battery-options")).Content.ReadFromJsonAsync<string[]>(Json);
        Assert.Empty(empty!);
    }

    [Fact]
    public async Task A_registration_is_published_normalized_and_seen_by_a_colleague_without_any_files()
    {
        var s = await SetupAsync();

        var created = await Created(await Register(s.Engineer, s, Fields(s.EngineerId, vin: " lvshcamb1ce054249 ", comment: "  first run ")));
        var seen = Assert.Single((await ListAsync(s.Other, s)).Items);

        Assert.Equal("synced", created.SyncState);
        Assert.Equal("LVSHCAMB1CE054249", seen.Vin);
        Assert.Equal("first run", seen.Comment);
        Assert.Equal(Validities.Pending, seen.Validity);
        Assert.Equal(s.EngineerId, seen.RegisteredBy);
        Assert.Equal("Engineer Eve", seen.ExecutorName);
    }

    [Theory]
    [InlineData("name", "")]
    [InlineData("testDate", "2026-13-01")]
    [InlineData("vin", "has space")]
    [InlineData("vin", "")]
    [InlineData("vehicleModel", "0123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789X")]
    public async Task Each_checked_field_is_named_in_the_error(string field, string value)
    {
        var s = await SetupAsync();
        var fields = new Dictionary<string, object?>
        {
            ["name"] = "Cold start", ["testDate"] = "2026-03-11", ["vin"] = "LVSHCAMB1CE054249", ["vehicleModel"] = "BYD Han", ["executorId"] = s.EngineerId,
        };
        fields[field] = value;

        var response = await s.Engineer.Browser.PostAsync($"/api/projects/{s.ProjectId}/experiments", new { opId = Op(), categoryId = s.CategoryId, fields });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var error = await response.Content.ReadFromJsonAsync<ApiErrorBody>();
        Assert.Equal(ErrorCodes.FieldInvalid, error?.Code);
        Assert.Equal(field, error?.Field);
    }

    [Fact]
    public async Task The_same_vin_date_and_name_registered_twice_gives_two_independent_records()
    {
        var s = await SetupAsync();

        var first = await Created(await Register(s.Engineer, s, Fields(s.EngineerId)));
        var second = await Created(await Register(s.Engineer, s, Fields(s.EngineerId)));

        Assert.NotEqual(first.Id, second.Id);
        Assert.Equal(2, (await ListAsync(s.Engineer, s)).Items.Count);
    }

    [Fact]
    public async Task Retrying_a_registration_with_the_same_operation_never_adds_a_second_record()
    {
        var s = await SetupAsync();
        var op = Op();

        await Created(await Register(s.Engineer, s, Fields(s.EngineerId), op));
        await Created(await Register(s.Engineer, s, Fields(s.EngineerId), op));

        Assert.Single((await ListAsync(s.Engineer, s)).Items);
    }

    private static Task<HttpResponseMessage> RegisterDirect(Computer by, Setup s, object fields, string? opId = null, string? validity = null) =>
        by.Browser.PostAsync($"/api/projects/{s.ProjectId}/experiments", new { opId = opId ?? Op(), validity, fields });

    [Theory]
    [InlineData("A1")]
    [InlineData("7")]
    [InlineData("LVSHCAMB1CE054249")]
    public async Task A_project_entry_needs_only_a_vehicle_identifier_and_a_test_name_and_a_colleague_sees_it(string vehicle)
    {
        var s = await SetupAsync();

        var created = await Created(await RegisterDirect(s.Engineer, s, new { name = " Cold start ", vin = vehicle }));
        var seen = Assert.Single((await Query(s.Other, s, "")).Items);

        Assert.Equal("synced", created.SyncState);
        Assert.Equal(created.Id, seen.Id);
        Assert.Equal("Cold start", seen.Name);
        Assert.Equal(vehicle, seen.Vin);
        Assert.Equal("", seen.CategoryId);
        Assert.Null(seen.TestId);
        Assert.Equal("", seen.TestDate);
        Assert.Equal("", seen.VehicleModel);
        Assert.Equal("", seen.ExecutorId);
        Assert.Null(seen.BatteryConfig);
        Assert.Null(seen.Comment);
        Assert.Equal(s.EngineerId, seen.RegisteredBy);
        Assert.Equal("Engineer Eve", seen.RegisteredByName);
        Assert.NotEqual(default, seen.CreatedAt);
    }

    [Fact]
    public async Task Optional_fields_that_are_blank_are_stored_as_not_provided_and_a_given_value_is_trimmed()
    {
        var s = await SetupAsync();

        var blank = await Created(await RegisterDirect(s.Engineer, s,
            new { name = "Blank", vin = "a1", testDate = "", vehicleModel = "  ", executorId = " ", batteryConfig = " ", comment = "\n" }));
        var given = await Created(await RegisterDirect(s.Engineer, s,
            new { name = "Given", vin = "a2", testDate = "2026-03-11", vehicleModel = " BYD Han ", executorId = s.OtherId, batteryConfig = " 75 kWh ", comment = " note " }));

        Assert.Equal(("", "", "", null, null, "A1"), (blank.TestDate, blank.VehicleModel, blank.ExecutorId, blank.BatteryConfig, blank.Comment, blank.Vin));
        Assert.Equal(("2026-03-11", "BYD Han", s.OtherId, "75 kWh", "note"), (given.TestDate, given.VehicleModel, given.ExecutorId, given.BatteryConfig, given.Comment));
        Assert.Equal(HttpStatusCode.BadRequest, (await RegisterDirect(s.Engineer, s, new { name = "Bad", vin = "A3", testDate = "2026-13-01" })).StatusCode);
    }

    [Theory]
    [InlineData("name")]
    [InlineData("vin")]
    public async Task A_project_entry_without_its_vehicle_or_test_name_is_refused_and_names_the_field(string missing)
    {
        var s = await SetupAsync();
        var fields = new Dictionary<string, object?> { ["name"] = "Cold start", ["vin"] = "A1" };
        fields.Remove(missing);

        var response = await RegisterDirect(s.Engineer, s, fields);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(missing, (await response.Content.ReadFromJsonAsync<ApiErrorBody>())?.Field);
        Assert.Empty((await Query(s.Engineer, s, "")).Items);
    }

    [Fact]
    public async Task Project_entries_with_the_same_vehicle_name_and_date_are_independent_but_retrying_one_operation_adds_nothing()
    {
        var s = await SetupAsync();
        var fields = new { name = "Cold start", vin = "A1", testDate = "2026-03-11" };
        var op = Op();

        var first = await Created(await RegisterDirect(s.Engineer, s, fields, op));
        var retry = await Created(await RegisterDirect(s.Engineer, s, fields, op));
        var second = await Created(await RegisterDirect(s.Engineer, s, fields));

        Assert.Equal(first.Id, retry.Id);
        Assert.NotEqual(first.Id, second.Id);
        Assert.Equal(2, (await Query(s.Admin, s, "")).Total);
    }

    [Fact]
    public async Task A_new_entry_always_starts_pending_and_cannot_be_registered_as_valid()
    {
        var s = await SetupAsync();

        var created = await Created(await RegisterDirect(s.Engineer, s, new { name = "Cold start", vin = "A1" }, validity: "valid"));

        Assert.Equal(Validities.Pending, created.Validity);
    }

    [Fact]
    public async Task Project_entries_and_legacy_category_records_share_one_ledger_and_an_entry_can_be_edited_and_judged()
    {
        var s = await SetupAsync();
        var legacy = await Created(await Register(s.Engineer, s, Fields(s.EngineerId)));
        var direct = await Created(await RegisterDirect(s.Engineer, s, new { name = "Direct", vin = "A1" }));

        var edit = await s.Engineer.Browser.PutAsync($"/api/projects/{s.ProjectId}/experiments/{direct.Id}",
            new { opId = Op(), baseVersion = 1, fields = new { name = "Direct", vin = "A1", comment = "added later" } });
        var judged = await s.Engineer.Browser.PostAsync($"/api/projects/{s.ProjectId}/experiments/{direct.Id}/validity", new { opId = Op(), baseVersion = 2, validity = "valid" });

        Assert.Equal(HttpStatusCode.OK, edit.StatusCode);
        Assert.Equal(HttpStatusCode.OK, judged.StatusCode);
        var all = (await Query(s.Other, s, "")).Items;
        Assert.Equal(2, all.Count);
        Assert.Equal("added later", all.Single(i => i.Id == direct.Id).Comment);
        Assert.Equal(s.CategoryId, all.Single(i => i.Id == legacy.Id).CategoryId);
        Assert.Single((await ListAsync(s.Other, s)).Items);
    }

    [Fact]
    public async Task A_project_entry_saved_offline_is_published_once_when_the_drive_returns()
    {
        var s = await SetupAsync();
        await ListAsync(s.Engineer, s);
        var hidden = _share.Path + "-offline";
        Directory.Move(_share.Path, hidden);

        var saved = await Created(await RegisterDirect(s.Engineer, s, new { name = "Field", vin = "A1" }));
        Directory.Move(hidden, _share.Path);
        await s.Engineer.Services.GetRequiredService<SyncEngine>().RunAsync();
        await s.Engineer.Services.GetRequiredService<SyncEngine>().RunAsync();

        Assert.Equal("pending", saved.SyncState);
        Assert.Equal("Field", Assert.Single((await Query(s.Other, s, "")).Items).Name);
    }

    [Fact]
    public async Task Registering_for_a_colleague_records_both_people_and_only_the_submitter_can_judge()
    {
        var s = await SetupAsync();
        var created = await Created(await Register(s.Other, s, Fields(s.EngineerId)));
        Assert.Equal(s.OtherId, created.RegisteredBy);
        Assert.Equal(s.EngineerId, created.ExecutorId);
        string Url(string id) => $"/api/projects/{s.ProjectId}/experiments/{id}/validity";

        var byExecutor = await s.Engineer.Browser.PostAsync(Url(created.Id), new { opId = Op(), baseVersion = 1, validity = "valid" });
        var byAdmin = await s.Admin.Browser.PostAsync(Url(created.Id), new { opId = Op(), baseVersion = 1, validity = "invalid" });
        Assert.Equal(HttpStatusCode.Forbidden, byExecutor.StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, byAdmin.StatusCode);
        Assert.Equal(Validities.Pending, Assert.Single((await ListAsync(s.Admin, s)).Items).Validity);

        var judged = await s.Other.Browser.PostAsync(Url(created.Id), new { opId = Op(), baseVersion = 1, validity = "valid" });
        var reversed = await s.Other.Browser.PostAsync(Url(created.Id), new { opId = Op(), baseVersion = 2, validity = "invalid" });

        Assert.Equal(HttpStatusCode.OK, judged.StatusCode);
        Assert.Equal(HttpStatusCode.OK, reversed.StatusCode);
        Assert.Equal(Validities.Invalid, Assert.Single((await ListAsync(s.Engineer, s)).Items).Validity);
    }

    [Fact]
    public async Task Any_approved_member_can_edit_basic_fields_without_changing_the_submitter_or_the_validity()
    {
        var s = await SetupAsync();
        var created = await Created(await Register(s.Other, s, Fields(s.EngineerId)));
        await s.Other.Browser.PostAsync($"/api/projects/{s.ProjectId}/experiments/{created.Id}/validity", new { opId = Op(), baseVersion = 1, validity = "valid" });
        string Url() => $"/api/projects/{s.ProjectId}/experiments/{created.Id}";

        var byAdmin = await s.Admin.Browser.PutAsync(Url(), new { opId = Op(), baseVersion = 2, fields = Fields(s.AdminId, "Renamed by admin", comment: "checked") });
        var byExecutor = await s.Engineer.Browser.PutAsync(Url(), new { opId = Op(), baseVersion = 3, fields = Fields(s.AdminId, "Renamed by admin", comment: "executor note") });

        Assert.Equal(HttpStatusCode.OK, byAdmin.StatusCode);
        Assert.Equal(HttpStatusCode.OK, byExecutor.StatusCode);
        var item = Assert.Single((await ListAsync(s.Engineer, s)).Items);
        Assert.Equal("executor note", item.Comment);
        Assert.Equal(s.AdminId, item.ExecutorId);
        Assert.Equal(s.OtherId, item.RegisteredBy);
        Assert.Equal(Validities.Valid, item.Validity);
        Assert.Equal(4, item.Version);
    }

    [Fact]
    public async Task A_rejected_judgement_or_a_stale_edit_leaves_the_published_record_unchanged()
    {
        var s = await SetupAsync();
        var created = await Created(await Register(s.Other, s, Fields(s.EngineerId)));

        var rejected = await s.Engineer.Browser.PostAsync($"/api/projects/{s.ProjectId}/experiments/{created.Id}/validity",
            new { opId = Op(), baseVersion = 1, validity = "invalid" });
        var stale = await s.Admin.Browser.PutAsync($"/api/projects/{s.ProjectId}/experiments/{created.Id}",
            new { opId = Op(), baseVersion = 0, fields = Fields(s.EngineerId, "Stale") });

        Assert.Equal(HttpStatusCode.Forbidden, rejected.StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, stale.StatusCode);
        var item = Assert.Single((await ListAsync(s.Other, s)).Items);
        Assert.Equal(Validities.Pending, item.Validity);
        Assert.Equal("Cold start", item.Name);
    }

    [Fact]
    public async Task The_history_lists_registration_edits_and_validity_with_operator_time_and_before_after_values()
    {
        var s = await SetupAsync();
        var created = await Created(await Register(s.Other, s, Fields(s.EngineerId)));
        s.Admin.Factory.Time.Advance(TimeSpan.FromMinutes(5));
        await s.Admin.Browser.PutAsync($"/api/projects/{s.ProjectId}/experiments/{created.Id}",
            new { opId = Op(), baseVersion = 1, fields = Fields(s.AdminId, "Cold start", comment: "checked") });
        await s.Other.Browser.PostAsync($"/api/projects/{s.ProjectId}/experiments/{created.Id}/validity", new { opId = Op(), baseVersion = 2, validity = "valid" });

        var response = await s.Engineer.Browser.GetAsync($"/api/projects/{s.ProjectId}/experiments/{created.Id}/history");
        var history = (await response.Content.ReadFromJsonAsync<List<ExperimentHistoryEntry>>(Json))!;

        Assert.Equal(["registered", "edited", "validity"], history.Select(h => h.Kind).ToArray());
        Assert.Equal([s.OtherId, s.AdminId, s.OtherId], history.Select(h => h.ActorId).ToArray());
        Assert.Equal("Other Olga", history[0].ActorName);
        Assert.True(history[1].At > history[0].At);
        var edit = history[1].Changes;
        Assert.Contains(edit, c => c.Field == "executorId" && c.Before == "Engineer Eve" && c.After == "Admin Ada");
        Assert.Contains(edit, c => c.Field == "comment" && c.Before is null && c.After == "checked");
        Assert.DoesNotContain(edit, c => c.Field == "name");
        var judged = Assert.Single(history[2].Changes);
        Assert.Equal(("validity", "pending", "valid"), (judged.Field, judged.Before, judged.After));
    }

    [Fact]
    public async Task A_record_without_published_history_answers_an_empty_history_and_an_unknown_one_is_not_found()
    {
        var s = await SetupAsync();
        var created = await Created(await Register(s.Engineer, s, Fields(s.EngineerId)));

        var known = await s.Admin.Browser.GetAsync($"/api/projects/{s.ProjectId}/experiments/{created.Id}/history");
        var unknown = await s.Admin.Browser.GetAsync($"/api/projects/{s.ProjectId}/experiments/{Guid.NewGuid()}/history");

        Assert.Equal("registered", Assert.Single((await known.Content.ReadFromJsonAsync<List<ExperimentHistoryEntry>>(Json))!).Kind);
        Assert.Equal(HttpStatusCode.NotFound, unknown.StatusCode);
    }

    [Fact]
    public async Task Two_edits_from_the_same_version_conflict_and_the_published_value_stays()
    {
        var s = await SetupAsync();
        var created = await Created(await Register(s.Engineer, s, Fields(s.EngineerId)));
        string Url() => $"/api/projects/{s.ProjectId}/experiments/{created.Id}";

        var first = await s.Engineer.Browser.PutAsync(Url(), new { opId = Op(), baseVersion = 1, fields = Fields(s.EngineerId, "First") });
        var second = await s.Admin.Browser.PutAsync(Url(), new { opId = Op(), baseVersion = 1, fields = Fields(s.EngineerId, "Second") });

        Assert.Equal(HttpStatusCode.OK, first.StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, second.StatusCode);
        Assert.Equal(ErrorCodes.VersionConflict, await CodeAsync(second));
        Assert.Equal("First", Assert.Single((await ListAsync(s.Admin, s)).Items).Name);
    }

    [Fact]
    public async Task A_registration_saved_while_offline_is_listed_as_waiting_and_published_once_when_the_drive_returns()
    {
        var s = await SetupAsync();
        await ListAsync(s.Engineer, s);
        var hidden = _share.Path + "-offline";
        Directory.Move(_share.Path, hidden);

        var saved = await Created(await Register(s.Engineer, s, Fields(s.EngineerId, comment: "field note")));
        var offlineList = await ListAsync(s.Engineer, s);
        Directory.Move(hidden, _share.Path);
        await s.Engineer.Services.GetRequiredService<SyncEngine>().RunAsync();
        await s.Engineer.Services.GetRequiredService<SyncEngine>().RunAsync();

        Assert.Equal("pending", saved.SyncState);
        Assert.True(offlineList.Stale);
        Assert.Equal("field note", Assert.Single(offlineList.Items).Comment);
        var after = await ListAsync(s.Other, s);
        Assert.Equal("field note", Assert.Single(after.Items).Comment);
        Assert.Equal("synced", Assert.Single((await ListAsync(s.Engineer, s)).Items).SyncState);
    }

    [Fact]
    public async Task An_offline_registration_into_a_category_archived_meanwhile_is_set_aside_but_kept()
    {
        var s = await SetupAsync();
        await ListAsync(s.Engineer, s);
        var hidden = _share.Path + "-offline";
        Directory.Move(_share.Path, hidden);
        await Created(await Register(s.Engineer, s, Fields(s.EngineerId)));
        Directory.Move(hidden, _share.Path);
        var category = (await (await s.Admin.Browser.GetAsync("/api/catalog")).Content.ReadFromJsonAsync<CatalogView>(Json))!.Projects[0].Categories[0];
        await s.Admin.Browser.PatchAsync($"/api/projects/{s.ProjectId}/categories/{category.Id}", new { opId = Op(), archived = true, baseVersion = category.Version });

        await s.Engineer.Services.GetRequiredService<SyncEngine>().RunAsync();

        var operation = Assert.Single(s.Engineer.Services.GetRequiredService<OutboxStore>().List(s.Engineer.AccountId, OutboxStatus.Conflict));
        Assert.Equal(ErrorCodes.Archived, operation.LastErrorCode);
        Assert.Equal(1, s.Engineer.Services.GetRequiredService<OutboxStore>().DraftCount(s.Engineer.AccountId));
        Assert.Empty((await ListAsync(s.Other, s)).Items);
    }

    private static async Task<ExperimentList> Query(Computer by, Setup s, string query) =>
        (await (await by.Browser.GetAsync($"/api/projects/{s.ProjectId}/experiments?{query}")).Content.ReadFromJsonAsync<ExperimentList>(Json))!;

    private static async Task RegisterManyAsync(Computer by, Setup s, int count, string categoryId, string executorId, string model = "BYD Han")
    {
        for (var i = 0; i < count; i++)
        {
            var date = new DateOnly(2026, 1, 1).AddDays(i).ToString("yyyy-MM-dd");
            await Created(await by.Browser.PostAsync($"/api/projects/{s.ProjectId}/experiments", new
            {
                opId = Op(), categoryId,
                fields = new { name = $"Run {i:D2}", testDate = date, vin = $"VIN{i:D4}ABC", vehicleModel = model, executorId },
            }));
        }
    }

    [Fact]
    public async Task The_ledger_pages_in_date_order_and_reports_the_total()
    {
        var s = await SetupAsync();
        await RegisterManyAsync(s.Engineer, s, 30, s.CategoryId, s.EngineerId);

        var first = await Query(s.Other, s, $"categoryId={s.CategoryId}&page=1&pageSize=25");
        var second = await Query(s.Other, s, $"categoryId={s.CategoryId}&page=2&pageSize=25");

        Assert.Equal(30, first.Total);
        Assert.Equal(25, first.Items.Count);
        Assert.Equal(5, second.Items.Count);
        Assert.Equal("Run 29", first.Items[0].Name);
        Assert.Equal("Run 00", second.Items[^1].Name);
        Assert.Equal(30, first.Items.Concat(second.Items).Select(i => i.Id).Distinct().Count());
        Assert.Equal(100, (await Query(s.Other, s, $"categoryId={s.CategoryId}&pageSize=1000")).PageSize);
    }

    [Fact]
    public async Task The_ledger_sorts_by_a_column_across_pages_and_ignores_unknown_columns()
    {
        var s = await SetupAsync();
        await RegisterManyAsync(s.Engineer, s, 30, s.CategoryId, s.EngineerId);

        var up = await Query(s.Other, s, $"categoryId={s.CategoryId}&sort=name&dir=asc&page=1&pageSize=25");
        var down = await Query(s.Other, s, $"categoryId={s.CategoryId}&sort=name&dir=desc&page=2&pageSize=25");
        var vehicle = await Query(s.Other, s, $"categoryId={s.CategoryId}&sort=vehicle&dir=desc&pageSize=25");
        var executor = await Query(s.Other, s, $"categoryId={s.CategoryId}&sort=executor&dir=asc&pageSize=25");
        var unknown = await Query(s.Other, s, $"categoryId={s.CategoryId}&sort=id;drop&dir=asc&pageSize=25");

        Assert.Equal("Run 00", up.Items[0].Name);
        Assert.Equal("Run 24", up.Items[^1].Name);
        Assert.Equal("Run 04", down.Items[0].Name);
        Assert.Equal("Run 29", vehicle.Items[0].Name);
        Assert.Equal(25, executor.Items.Count);
        Assert.Equal("Run 29", unknown.Items[0].Name);
    }

    [Fact]
    public async Task Filters_narrow_the_ledger_and_combine()
    {
        var s = await SetupAsync();
        await RegisterManyAsync(s.Engineer, s, 10, s.CategoryId, s.EngineerId);
        await RegisterManyAsync(s.Other, s, 3, s.CategoryId, s.OtherId, model: "Link 08");
        var id = (await Query(s.Admin, s, "")).Items.First(i => i.Name == "Run 03").Id;
        await s.Engineer.Browser.PostAsync($"/api/projects/{s.ProjectId}/experiments/{id}/validity", new { opId = Op(), baseVersion = 1, validity = "valid" });
        string C(string more) => $"categoryId={s.CategoryId}&{more}";

        Assert.Equal(13, (await Query(s.Admin, s, C(""))).Total);
        Assert.Equal(1, (await Query(s.Admin, s, C("q=vin0003"))).Total);
        Assert.Equal(1, (await Query(s.Admin, s, C("q=RUN 04"))).Total);
        Assert.Equal(5, (await Query(s.Admin, s, C("from=2026-01-02&to=2026-01-04"))).Total);
        Assert.Equal(1, (await Query(s.Admin, s, C("validity=valid"))).Total);
        Assert.Equal(12, (await Query(s.Admin, s, C("validity=pending"))).Total);
        Assert.Equal(3, (await Query(s.Admin, s, C($"executorId={s.OtherId}"))).Total);
        Assert.Equal(3, (await Query(s.Admin, s, C("model=link"))).Total);
        Assert.Equal(1, (await Query(s.Admin, s, C($"executorId={s.EngineerId}&from=2026-01-03&to=2026-01-03"))).Total);
        Assert.Equal(0, (await Query(s.Admin, s, C("q=%"))).Total);
    }

    [Fact]
    public async Task A_category_filter_covers_its_subcategories_but_not_the_other_way_round()
    {
        var s = await SetupAsync();
        var child = await (await s.Admin.Browser.PostAsync($"/api/projects/{s.ProjectId}/categories", new { opId = Op(), name = "spring", parentId = s.CategoryId })).Content.ReadFromJsonAsync<NodeView>(Json);
        var rejected = await Register(s.Engineer, s, Fields(s.EngineerId));
        Assert.Equal(HttpStatusCode.Conflict, rejected.StatusCode);
        Assert.Equal(ErrorCodes.CategoryNotLeaf, await CodeAsync(rejected));
        await RegisterManyAsync(s.Engineer, s, 3, child!.Id, s.EngineerId);

        Assert.Equal(3, (await Query(s.Admin, s, $"categoryId={s.CategoryId}")).Total);
        Assert.Equal(3, (await Query(s.Admin, s, $"categoryId={child.Id}")).Total);
    }

    [Fact]
    public async Task Tests_are_project_local_and_only_leaves_accept_records()
    {
        var s = await SetupAsync();
        var root = $"/api/projects/{s.ProjectId}";
        var categories = root + "/categories";
        var tests = root + "/tests";
        var childResponse = await s.Engineer.Browser.PostAsync(categories, new { opId = Op(), parentId = s.CategoryId, name = "Low temperature" });
        var child = (await childResponse.Content.ReadFromJsonAsync<NodeView>(Json))!;
        var tooDeep = await s.Engineer.Browser.PostAsync(categories, new { opId = Op(), parentId = child.Id, name = "Third level" });
        Assert.Equal(ErrorCodes.CategoryDepth, await CodeAsync(tooDeep));
        var nonLeaf = await s.Engineer.Browser.PostAsync(tests, new { opId = Op(), parentId = s.CategoryId, name = "Warm-up" });
        Assert.Equal(ErrorCodes.CategoryNotLeaf, await CodeAsync(nonLeaf));

        var created = await s.Engineer.Browser.PostAsync(tests, new { opId = Op(), parentId = child.Id, name = "Warm-up" });
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var test = (await created.Content.ReadFromJsonAsync<TestDefinition>(Json))!;
        var duplicate = await s.Other.Browser.PostAsync(tests, new { opId = Op(), parentId = child.Id, name = "WARM-UP" });
        Assert.Equal(ErrorCodes.NameConflict, await CodeAsync(duplicate));
        var otherTest = await s.Engineer.Browser.PostAsync(tests, new { opId = Op(), parentId = child.Id, name = "Defrost" });
        Assert.Equal(HttpStatusCode.Created, otherTest.StatusCode);
        var defrost = (await otherTest.Content.ReadFromJsonAsync<TestDefinition>(Json))!;

        foreach (var definition in new[] { test, defrost, test })
        {
            var record = await Created(await s.Engineer.Browser.PostAsync(root + "/experiments", new
            {
                opId = Op(), categoryId = child.Id, testId = definition.Id, fields = Fields(s.EngineerId, "Ignored client name"),
            }));
            Assert.Equal(definition.Name, record.Name);
            Assert.Equal(definition.Id, record.TestId);
        }
        Assert.Equal(2, (await Query(s.Other, s, $"testId={test.Id}")).Total);
        Assert.Equal(1, (await Query(s.Other, s, $"testId={defrost.Id}")).Total);
    }

    [Fact]
    public async Task A_fresh_profile_reads_the_project_ledger_across_legacy_categories_without_merging_or_leaking_records()
    {
        var s = await SetupAsync();
        var first = await Created(await Register(s.Engineer, s, new
        {
            name = "Warm-up", testDate = "2026-03-11", vin = "LVSHCAMB1CE054249", vehicleModel = "BYD Han",
            executorId = s.EngineerId, batteryConfig = "FIGHTER", comment = "Original comment", dataset = "Historical dataset",
            legacyUrl = @"\\old-server\share\capture",
        }));
        var category = (await (await s.Admin.Browser.PostAsync($"/api/projects/{s.ProjectId}/categories",
            new { opId = Op(), name = "Summer" })).Content.ReadFromJsonAsync<NodeView>(Json))!;
        var second = await Created(await s.Other.Browser.PostAsync($"/api/projects/{s.ProjectId}/experiments",
            new { opId = Op(), categoryId = category.Id, fields = Fields(s.OtherId, "Warm-up") }));
        var another = (await (await s.Admin.Browser.PostAsync("/api/projects", new { opId = Op(), name = "Another project" })).Content.ReadFromJsonAsync<ProjectView>(Json))!;
        var otherCategory = (await (await s.Admin.Browser.PostAsync($"/api/projects/{another.Id}/categories",
            new { opId = Op(), name = "Winter" })).Content.ReadFromJsonAsync<NodeView>(Json))!;
        var privateRecord = await Created(await s.Admin.Browser.PostAsync($"/api/projects/{another.Id}/experiments",
            new { opId = Op(), categoryId = otherCategory.Id, fields = Fields(s.AdminId, "Warm-up") }));

        var fresh = await JoinedAsync("Fresh reader", s.Admin);
        var ledger = await Query(fresh, s, "");
        Assert.Equal(new[] { first.Id, second.Id }.Order(), ledger.Items.Select(row => row.Id).Order());
        Assert.Equal(2, ledger.Total);
        Assert.Equal(first.CategoryId, ledger.Items.Single(row => row.Id == first.Id).CategoryId);
        Assert.Equal(second.TestId, ledger.Items.Single(row => row.Id == second.Id).TestId);
        var oldLink = await fresh.Browser.GetAsync($"/api/projects/{s.ProjectId}/experiments/{first.Id}");
        oldLink.EnsureSuccessStatusCode();
        var details = (await oldLink.Content.ReadFromJsonAsync<ExperimentView>(Json))!;
        Assert.Equal("Original comment", details.Comment);
        Assert.Equal("Historical dataset", details.Dataset);
        Assert.Equal(@"\\old-server\share\capture", details.LegacyUrl);
        Assert.Equal("FIGHTER", details.BatteryConfig);
        Assert.Equal(first.RegisteredBy, details.RegisteredBy);
        Assert.Equal(first.CreatedAt, details.CreatedAt);
        Assert.Equal(HttpStatusCode.NotFound, (await fresh.Browser.GetAsync($"/api/projects/{s.ProjectId}/experiments/{privateRecord.Id}")).StatusCode);
    }

    [Fact]
    public async Task Existing_records_are_grouped_and_keep_their_original_ids()
    {
        var s = await SetupAsync();
        var first = await Created(await Register(s.Engineer, s, Fields(s.EngineerId, "Warm-up")));
        var second = await Created(await Register(s.Other, s, Fields(s.OtherId, "WARM-UP")));
        var catalog = await (await s.Other.Browser.GetAsync("/api/catalog")).Content.ReadFromJsonAsync<CatalogView>(Json);
        var test = Assert.Single(Assert.Single(catalog!.Projects).Tests!);
        Assert.Equal(first.TestId, test.Id);
        Assert.Equal(second.TestId, test.Id);
        var records = await Query(s.Admin, s, $"testId={test.Id}");
        Assert.Equal(new[] { first.Id, second.Id }.Order(), records.Items.Select(record => record.Id).Order());

        var rejected = await s.Admin.Browser.PostAsync($"/api/projects/{s.ProjectId}/categories",
            new { opId = Op(), parentId = s.CategoryId, name = "Too late" });
        Assert.Equal(ErrorCodes.CategoryHasTests, await CodeAsync(rejected));
    }

    [Fact]
    public async Task Header_options_and_workbooks_match_exact_sets_across_pages()
    {
        var s = await SetupAsync();
        var first = await Created(await Register(s.Engineer, s, Fields(s.EngineerId, "Run", comment: "left, right")));
        await Created(await Register(s.Other, s, Fields(s.OtherId, "Run 2")));
        await Created(await Register(s.Other, s, Fields(s.OtherId, "Run 3", comment: "left, right")));
        var url = $"/api/projects/{s.ProjectId}/experiments/query?pageSize=1";
        var choice = new { selections = new { name = new[] { "Run", "Run 2" }, comment = new[] { "left, right" }, files = new[] { "0" } } };
        var names = await (await s.Admin.Browser.PostAsync(url + "&options=name", choice)).Content.ReadFromJsonAsync<string[]>(Json);
        Assert.Equal(new[] { "Run", "Run 3" }, names!.Order());
        var list = await (await s.Admin.Browser.PostAsync(url, choice)).Content.ReadFromJsonAsync<ExperimentList>(Json);
        Assert.Equal(1, list!.Total);
        Assert.Equal(first.Id, Assert.Single(list.Items).Id);
        var blank = new { selections = new { comment = new[] { "" }, battery = new[] { "" } } };
        var blanks = await (await s.Admin.Browser.PostAsync(url, blank)).Content.ReadFromJsonAsync<ExperimentList>(Json);
        Assert.Equal("Run 2", Assert.Single(blanks!.Items).Name);
        using var response = await s.Admin.Browser.PostAsync(url + "&columns=name", choice);
        response.EnsureSuccessStatusCode();
        using var zip = new System.IO.Compression.ZipArchive(await response.Content.ReadAsStreamAsync());
        using var sheet = zip.GetEntry("xl/worksheets/sheet1.xml")!.Open();
        var xml = System.Xml.Linq.XDocument.Load(sheet);
        Assert.Equal(2, xml.Descendants(xml.Root!.Name.Namespace + "row").Count());
        Assert.Equal(HttpStatusCode.BadRequest, (await s.Admin.Browser.PostAsync(url + "&options=date", choice)).StatusCode);
    }

    [Fact]
    public async Task Backup_requires_admin_and_preserves_metadata_and_project_directories()
    {
        var s = await SetupAsync();
        await Created(await Register(s.Engineer, s, Fields(s.EngineerId)));
        const string url = "/api/maintenance/backup";
        Assert.Equal(HttpStatusCode.Forbidden, (await s.Engineer.Browser.PostAsync(url, new { })).StatusCode);
        using var response = await s.Admin.Browser.PostAsync(url, new { });
        response.EnsureSuccessStatusCode();
        var backup = await response.Content.ReadFromJsonAsync<StlaTdm.Api.Features.Uploads.BackupStatus>(Json);
        Assert.Equal(backup, await (await s.Admin.Browser.GetAsync(url)).Content.ReadFromJsonAsync<StlaTdm.Api.Features.Uploads.BackupStatus>(Json));
        using var zip = System.IO.Compression.ZipFile.OpenRead(backup!.Path!);
        Assert.NotNull(zip.GetEntry(".stla-tdm/catalog/commits.log"));
        Assert.NotNull(zip.GetEntry($".stla-tdm/projects/{s.ProjectId}/commits.log"));
        Assert.Contains(zip.Entries, entry => entry.FullName.EndsWith("/resources/", StringComparison.Ordinal));
        Assert.DoesNotContain(zip.Entries, entry => entry.Name == "state.sqlite");
    }

    [Fact]
    public async Task Favorite_record_and_vehicle_filters_also_scope_custom_workbook_columns()
    {
        var s = await SetupAsync();
        var first = await Created(await Register(s.Engineer, s, Fields(s.EngineerId, "=Favorite test")));
        await Created(await Register(s.Other, s, Fields(s.OtherId, "Another test")));
        var selection = $"recordIds={first.Id}&vehicles={first.Vin}&submitter={s.EngineerId}&originals=missing";
        Assert.Equal(first.Id, Assert.Single((await Query(s.Admin, s, selection)).Items).Id);
        Assert.Empty((await Query(s.Admin, s, "recordIds=")).Items);

        var path = $"/api/projects/{s.ProjectId}/experiments/export?{selection}";
        using var invalid = await s.Admin.Browser.GetAsync(path + "&columns=name,name");
        Assert.Equal(HttpStatusCode.BadRequest, invalid.StatusCode);
        using var response = await s.Admin.Browser.GetAsync(path + "&columns=vehicle,name");
        response.EnsureSuccessStatusCode();
        using var zip = new System.IO.Compression.ZipArchive(await response.Content.ReadAsStreamAsync());
        using var sheet = zip.GetEntry("xl/worksheets/sheet1.xml")!.Open();
        var xml = System.Xml.Linq.XDocument.Load(sheet);
        var ns = xml.Root!.Name.Namespace;
        Assert.Equal(new[] { "VIN", "Test name", first.Vin, first.Name }, xml.Descendants(ns + "t").Select(cell => cell.Value));
        Assert.Empty(xml.Descendants(ns + "f"));
    }

    [Fact]
    public async Task Test_scoped_filters_and_export_use_the_same_name_key_and_search_only_VIN()
    {
        var s = await SetupAsync();
        var first = await Created(await Register(s.Engineer, s, Fields(s.EngineerId, "Scan 2026")));
        var second = await Created(await Register(s.Other, s, Fields(s.OtherId, "\u017fcan 2026")));
        var selection = $"testId={first.TestId}";

        Assert.Equal(first.TestId, second.TestId);
        Assert.Equal(new[] { first.Id, second.Id }.Order(), (await Query(s.Admin, s, selection)).Items.Select(row => row.Id).Order());
        Assert.Empty((await Query(s.Admin, s, selection + "&q=2026")).Items);
        Assert.Equal(2, (await Query(s.Admin, s, selection + "&q=54249")).Total);
        Assert.Equal(2, (await Query(s.Admin, s, $"categoryId={s.CategoryId}&q=2026")).Total);

        using var response = await s.Admin.Browser.GetAsync($"/api/projects/{s.ProjectId}/experiments/export?{selection}&q=2026");
        response.EnsureSuccessStatusCode();
        using var zip = new System.IO.Compression.ZipArchive(await response.Content.ReadAsStreamAsync());
        using var sheet = zip.GetEntry("xl/worksheets/sheet1.xml")!.Open();
        var xml = System.Xml.Linq.XDocument.Load(sheet);
        Assert.Single(xml.Descendants(xml.Root!.Name.Namespace + "row"));
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task A_legacy_draft_in_a_parent_category_stays_private_offline_and_publishes_once(bool wasRejected)
    {
        var s = await SetupAsync();
        var child = await s.Admin.Browser.PostAsync($"/api/projects/{s.ProjectId}/categories",
            new { opId = Op(), parentId = s.CategoryId, name = "Child" });
        Assert.Equal(HttpStatusCode.Created, child.StatusCode);
        await s.Engineer.Browser.GetAsync("/api/catalog");
        var outbox = s.Engineer.Services.GetRequiredService<OutboxStore>();
        var opId = Op();
        var id = Guid.ParseExact(opId, "N").ToString("D");
        const string name = "Unpublished legacy test";
        var payload = ChangeStore.Serialize(new
        {
            id, categoryId = s.CategoryId, registeredBy = s.EngineerId, fields = Fields(s.EngineerId, name, comment: "field note"),
        });
        outbox.Enqueue(new Draft(Op(), s.Engineer.AccountId, id, "experiment", payload),
            new OutboxOperation(opId, s.Engineer.AccountId, s.EngineerId, s.ProjectId, ExperimentActions.Create, id,
                0, payload, OutboxStatus.Pending, 0, null, null, DateTimeOffset.UtcNow));
        if (wasRejected) outbox.MarkConflict(opId, ErrorCodes.CategoryNotLeaf);

        var otherCatalog = (await (await s.Other.Browser.GetAsync("/api/catalog")).Content.ReadFromJsonAsync<CatalogView>(Json))!;
        Assert.Empty(Assert.Single(otherCatalog.Projects).Tests!);
        var hidden = _share.Path + "-offline";
        Directory.Move(_share.Path, hidden);
        try
        {
            var stale = (await (await s.Engineer.Browser.GetAsync("/api/catalog")).Content.ReadFromJsonAsync<CatalogView>(Json))!;
            Assert.True(stale.Stale);
            var test = Assert.Single(Assert.Single(stale.Projects).Tests!);
            Assert.True(test.PendingOnly);
            var draft = Assert.Single((await Query(s.Engineer, s, $"testId={test.Id}")).Items);
            var projectDraft = Assert.Single((await Query(s.Engineer, s, "")).Items);
            Assert.Equal(id, projectDraft.Id);
            Assert.Equal(draft.TestId, projectDraft.TestId);
            Assert.Equal(id, draft.Id);
            Assert.Equal("field note", draft.Comment);
        }
        finally
        {
            Directory.Move(hidden, _share.Path);
        }

        var sync = s.Engineer.Services.GetRequiredService<SyncEngine>();
        Assert.Equal(1, (await sync.RunAsync()).Published);
        Assert.Equal(0, (await sync.RunAsync()).Published);
        Assert.Equal(id, Assert.Single((await ListAsync(s.Other, s)).Items).Id);
        Assert.Equal(payload, Assert.Single(outbox.List(s.Engineer.AccountId, OutboxStatus.Published)).Payload);
        Assert.Equal(HttpStatusCode.Conflict, (await Register(s.Engineer, s, Fields(s.EngineerId))).StatusCode);
    }

    [Fact]
    public async Task Edits_reach_the_index_and_the_ledger_keeps_answering_when_the_drive_is_away()
    {
        var s = await SetupAsync();
        var created = await Created(await Register(s.Engineer, s, Fields(s.EngineerId, "Original")));
        await s.Engineer.Browser.PutAsync($"/api/projects/{s.ProjectId}/experiments/{created.Id}", new { opId = Op(), baseVersion = 1, fields = Fields(s.EngineerId, "Edited") });
        Assert.Equal("Edited", Assert.Single((await Query(s.Other, s, $"categoryId={s.CategoryId}")).Items).Name);
        var hidden = _share.Path + "-offline";
        Directory.Move(_share.Path, hidden);

        var offline = await Query(s.Other, s, $"categoryId={s.CategoryId}&q=edited");
        Directory.Move(hidden, _share.Path);

        Assert.True(offline.Stale);
        Assert.Equal("Edited", Assert.Single(offline.Items).Name);
        var index = s.Other.Services.GetRequiredService<ExperimentIndex>();
        Assert.Equal(4, index.Cursor(s.ProjectId));
    }
    [Fact]
    public async Task An_offline_registration_survives_closing_the_program_and_is_published_once_after_reconnecting()
    {
        using var profile = new TempDirectory();
        var hidden = _share.Path + "-offline";
        string projectId, categoryId;
        using (var first = new ApiFactory(profile))
        {
            var browser = new TestBrowser(first);
            await browser.RegisterAsync("restart-user", displayName: "Restart Rita");
            await browser.LoginAsync("restart-user");
            await browser.PutAsync("/api/workspace", new { sharedPath = _share.Path });
            await browser.PostAsync("/api/team/create");
            var project = await (await browser.PostAsync("/api/projects", new { opId = Op(), name = "byd01" })).Content.ReadFromJsonAsync<ProjectView>(Json);
            var category = await (await browser.PostAsync($"/api/projects/{project!.Id}/categories", new { opId = Op(), name = "winter" })).Content.ReadFromJsonAsync<NodeView>(Json);
            projectId = project.Id;
            categoryId = category!.Id;
            var me = (await (await browser.GetAsync("/api/team")).Content.ReadFromJsonAsync<StlaTdm.Api.Features.Team.TeamStatusResponse>(Json))!;
            Directory.Move(_share.Path, hidden);
            var saved = await browser.PostAsync($"/api/projects/{projectId}/experiments", new { opId = Op(), categoryId, fields = Fields(me.MemberId!, comment: "offline") });
            Assert.Equal(HttpStatusCode.Created, saved.StatusCode);
        }

        Directory.Move(hidden, _share.Path);
        using var second = new ApiFactory(profile);
        var again = new TestBrowser(second);
        await again.LoginAsync("restart-user");
        var accountId = (await again.RefreshSessionAsync()).Account!.Id;
        var waiting = second.Services.GetRequiredService<OutboxStore>().List(accountId, OutboxStatus.Pending);
        Assert.Single(waiting);

        await second.Services.GetRequiredService<SyncEngine>().RunAsync();
        await second.Services.GetRequiredService<SyncEngine>().RunAsync();

        Assert.Empty(second.Services.GetRequiredService<OutboxStore>().List(accountId, OutboxStatus.Pending));
        var list = await (await again.GetAsync($"/api/projects/{projectId}/experiments?categoryId={categoryId}")).Content.ReadFromJsonAsync<ExperimentList>(Json);
        var item = Assert.Single(list!.Items);
        Assert.Equal("offline", item.Comment);
        Assert.Equal("synced", item.SyncState);
    }

    [Fact]
    public async Task Clearing_the_local_caches_loses_no_saved_registration_and_the_index_rebuilds_from_the_drive()
    {
        var s = await SetupAsync();
        await ListAsync(s.Engineer, s);
        var hidden = _share.Path + "-offline";
        Directory.Move(_share.Path, hidden);
        await Created(await Register(s.Engineer, s, Fields(s.EngineerId, comment: "kept")));
        Directory.Move(hidden, _share.Path);

        using (var connection = s.Engineer.Services.GetRequiredService<StlaTdm.Api.Storage.StorageContext>().Database.OpenConnection())
        using (var command = connection.CreateCommand())
        {
            command.CommandText = "DELETE FROM experiment_index; DELETE FROM scope_cursor; DELETE FROM catalog_cache;";
            command.ExecuteNonQuery();
        }
        await s.Engineer.Services.GetRequiredService<SyncEngine>().RunAsync();

        var list = await ListAsync(s.Engineer, s);
        Assert.Equal("kept", Assert.Single(list.Items).Comment);
        Assert.Equal("synced", list.Items[0].SyncState);
        Assert.Equal(1, s.Engineer.Services.GetRequiredService<ExperimentIndex>().Query(s.ProjectId, new ExperimentQuery(null, null, null, null, null, null, null, 1, 10), null, 0, 10).Total);
    }

    [Fact]
    public async Task A_computer_revoked_while_holding_offline_registrations_keeps_them_but_publishes_nothing()
    {
        var s = await SetupAsync();
        await ListAsync(s.Engineer, s);
        var hidden = _share.Path + "-offline";
        Directory.Move(_share.Path, hidden);
        await Created(await Register(s.Engineer, s, Fields(s.EngineerId)));
        Directory.Move(hidden, _share.Path);
        await s.Admin.RevokeAsync(s.Engineer);

        var result = await s.Engineer.Services.GetRequiredService<SyncEngine>().RunAsync();

        Assert.Equal(1, result.Blocked);
        Assert.Equal(1, s.Engineer.Services.GetRequiredService<OutboxStore>().DraftCount(s.Engineer.AccountId));
        Assert.Empty((await ListAsync(s.Other, s)).Items);
        Assert.Equal(TeamStates.Revoked, await s.Engineer.StateAsync());
    }
    [Fact]
    public async Task A_computer_that_is_not_approved_cannot_list_or_register()
    {
        var admin = await JoinedAsync("Admin Ada", null);
        var newcomer = await Computer.StartAsync("Newcomer Nia", _share.Path);
        _computers.Add(newcomer);
        await newcomer.JoinAsync();

        Assert.Equal(HttpStatusCode.Forbidden, (await newcomer.Browser.GetAsync("/api/projects/x/experiments")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await newcomer.Browser.PostAsync("/api/projects/x/experiments", new { })).StatusCode);
        Assert.NotNull(admin);
    }

    private static object Row(int row, object fields, string? validity = null) => new { row, validity, fields };

    private static Task<HttpResponseMessage> Import(Computer by, Setup s, string batchId, params object[] rows) =>
        by.Browser.PostAsync($"/api/projects/{s.ProjectId}/experiments/import", new { batchId, categoryId = s.CategoryId, rows });

    private static async Task<ImportResult> Imported(HttpResponseMessage response)
    {
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<ImportResult>(Json))!;
    }

    [Fact]
    public async Task An_import_creates_each_valid_row_as_its_own_record_and_reports_the_rest_by_row_number()
    {
        var s = await SetupAsync();

        var result = await Imported(await Import(s.Engineer, s, Op(),
            Row(2, Fields(s.EngineerId, "Cold start", vin: "LVSHCAMB1CE054249"), "valid"),
            Row(3, Fields(s.OtherId, "Hot soak", date: "2026-03-12", vin: "lvshcamb1ce054250")),
            Row(4, Fields(s.EngineerId, "Bad VIN", vin: "bad vin")),
            Row(5, Fields("someone-who-left", "Stranger")),
            Row(6, Fields(s.EngineerId, "Odd state"), "maybe")));

        Assert.Equal(2, result.Created);
        Assert.Equal(3, result.NotCreated);
        Assert.Equal(["vin", "executorId", "validity"], result.Rows.Where(r => r.Status == "invalid").Select(r => r.Field!).ToArray());
        Assert.Equal([4, 5, 6], result.Rows.Where(r => r.Status == "invalid").Select(r => r.Row).ToArray());
        var seen = (await ListAsync(s.Other, s)).Items.OrderBy(e => e.Name).ToList();
        Assert.Equal(["Cold start", "Hot soak"], seen.Select(e => e.Name).ToArray());
        Assert.Equal(Validities.Valid, seen[0].Validity);
        Assert.Equal(Validities.Pending, seen[1].Validity);
        Assert.Equal("LVSHCAMB1CE054250", seen[1].Vin);
        Assert.All(seen, e => Assert.Equal(s.EngineerId, e.RegisteredBy));
    }

    [Fact]
    public async Task Sending_the_same_import_again_creates_nothing_twice()
    {
        var s = await SetupAsync();
        var batch = Op();
        var rows = new[] { Row(2, Fields(s.EngineerId, "One")), Row(3, Fields(s.EngineerId, "Two", vin: "LVSHCAMB1CE054250")) };

        var first = await Imported(await Import(s.Engineer, s, batch, rows));
        var again = await Imported(await Import(s.Engineer, s, batch, rows));
        var otherBatch = await Imported(await Import(s.Engineer, s, Op(), rows[0]));

        Assert.Equal(first.Rows.Select(r => r.Id), again.Rows.Select(r => r.Id));
        Assert.Equal(3, (await ListAsync(s.Admin, s)).Items.Count);
        Assert.NotEqual(first.Rows[0].Id, otherBatch.Rows[0].Id);
    }

    [Fact]
    public async Task An_import_needs_an_open_category_valid_batch_and_a_sensible_number_of_rows()
    {
        var s = await SetupAsync();
        var row = Row(2, Fields(s.EngineerId));

        Assert.Equal("field-invalid", await CodeAsync(await Import(s.Engineer, s, "not-a-guid", row)));
        Assert.Equal("field-invalid", await CodeAsync(await Import(s.Engineer, s, Op())));
        Assert.Equal("field-invalid", await CodeAsync(await Import(s.Engineer, s, Op(), Enumerable.Range(2, ExperimentService.MaxImportRows + 1).Select(i => Row(i, Fields(s.EngineerId))).ToArray())));
        var missing = await s.Engineer.Browser.PostAsync($"/api/projects/{s.ProjectId}/experiments/import", new { batchId = Op(), categoryId = Guid.NewGuid().ToString("D"), rows = new[] { row } });
        Assert.Equal(HttpStatusCode.NotFound, missing.StatusCode);
        var category = (await (await s.Admin.Browser.GetAsync("/api/catalog")).Content.ReadFromJsonAsync<CatalogView>(Json))!.Projects[0].Categories[0];
        await s.Admin.Browser.PatchAsync($"/api/projects/{s.ProjectId}/categories/{category.Id}", new { opId = Op(), archived = true, baseVersion = category.Version });
        Assert.Equal("archived", await CodeAsync(await Import(s.Engineer, s, Op(), row)));
    }

    [Fact]
    public async Task An_import_done_while_the_shared_drive_is_gone_is_queued_and_published_later()
    {
        var s = await SetupAsync();
        var folder = _share.Path + "-away";
        Directory.Move(_share.Path, folder);
        ImportResult result;
        try
        {
            result = await Imported(await Import(s.Engineer, s, Op(), Row(2, Fields(s.EngineerId, "Offline one")), Row(3, Fields(s.EngineerId, "Offline two", vin: "LVSHCAMB1CE054250"))));
        }
        finally
        {
            Directory.Move(folder, _share.Path);
        }
        var outbox = s.Engineer.Services.GetRequiredService<OutboxStore>();
        Assert.Equal(2, outbox.List(s.Engineer.AccountId, OutboxStatus.Pending).Count);

        var run = await s.Engineer.Services.GetRequiredService<SyncEngine>().RunAsync();

        Assert.Equal(2, result.Created);
        Assert.Equal(2, run.Published);
        Assert.Equal(2, (await ListAsync(s.Other, s)).Items.Count);
    }

    private static Task<HttpResponseMessage> ImportToProject(Computer by, Setup s, string batchId, params object[] rows) =>
        by.Browser.PostAsync($"/api/projects/{s.ProjectId}/experiments/import", new { batchId, rows });

    private static async Task<ExperimentList> ListProjectAsync(Computer by, Setup s) =>
        (await (await by.Browser.GetAsync($"/api/projects/{s.ProjectId}/experiments")).Content.ReadFromJsonAsync<ExperimentList>(Json))!;

    private static object ProjectRow(int row, object fields, string? validity = null, string? evidence = null) => new { row, validity, fields, evidence };

    [Fact]
    public async Task A_project_import_registers_independent_entries_with_only_the_required_fields_and_keeps_repeated_values()
    {
        var s = await SetupAsync();
        var same = new { name = "Cold start", vin = "A1", testDate = "2026-03-11" };

        var result = await Imported(await ImportToProject(s.Other, s, Op(),
            ProjectRow(2, same), ProjectRow(3, same),
            ProjectRow(4, new { name = "Bare", vin = "A2" }),
            ProjectRow(5, new { name = "Old", vin = "A3", dataset = "D:\\legacy\\set1", legacyUrl = @"\\share\old\run1" })));

        Assert.Equal(4, result.Created);
        var all = (await ListProjectAsync(s.Admin, s)).Items.OrderBy(e => e.Name).ThenBy(e => e.Vin).ToList();
        Assert.Equal(4, all.Count);
        Assert.All(all, e => Assert.Equal("", e.CategoryId));
        Assert.All(all, e => Assert.Equal(s.OtherId, e.RegisteredBy));
        Assert.Equal(2, all.Count(e => e.Name == "Cold start"));
        var bare = all.Single(e => e.Name == "Bare");
        Assert.Equal(("", "", ""), (bare.TestDate, bare.VehicleModel, bare.ExecutorId));
        var old = all.Single(e => e.Name == "Old");
        Assert.Equal(("D:\\legacy\\set1", @"\\share\old\run1"), (old.Dataset, old.LegacyUrl));
    }

    [Fact]
    public async Task Sending_a_project_import_again_creates_nothing_twice()
    {
        var s = await SetupAsync();
        var batch = Op();
        var rows = new[] { ProjectRow(2, new { name = "One", vin = "A1" }), ProjectRow(3, new { name = "One", vin = "A1" }) };

        var first = await Imported(await ImportToProject(s.Engineer, s, batch, rows));
        var again = await Imported(await ImportToProject(s.Engineer, s, batch, rows));

        Assert.Equal(first.Rows.Select(r => r.Id), again.Rows.Select(r => r.Id));
        Assert.Equal(2, (await ListProjectAsync(s.Admin, s)).Items.Count);
    }

    [Fact]
    public async Task An_imported_row_keeps_the_source_row_color_evidence_in_its_history_without_deciding_validity()
    {
        var s = await SetupAsync();

        var result = await Imported(await ImportToProject(s.Engineer, s, Op(),
            ProjectRow(2, new { name = "Colored", vin = "A1" }, "valid", "colored:rgb FFC6EFCE"),
            ProjectRow(3, new { name = "Plain", vin = "A2" }, null, "uncolored")));

        var colored = await s.Admin.Browser.GetAsync($"/api/projects/{s.ProjectId}/experiments/{result.Rows[0].Id}/history");
        var plain = await s.Admin.Browser.GetAsync($"/api/projects/{s.ProjectId}/experiments/{result.Rows[1].Id}/history");
        var coloredHistory = Assert.Single((await colored.Content.ReadFromJsonAsync<List<ExperimentHistoryEntry>>(Json))!);
        var plainHistory = Assert.Single((await plain.Content.ReadFromJsonAsync<List<ExperimentHistoryEntry>>(Json))!);

        Assert.Equal("colored:rgb FFC6EFCE", Assert.Single(coloredHistory.Changes, c => c.Field == "validityEvidence").After);
        Assert.Equal("uncolored", Assert.Single(plainHistory.Changes, c => c.Field == "validityEvidence").After);
        var items = (await ListProjectAsync(s.Admin, s)).Items;
        Assert.Equal(Validities.Valid, items.Single(e => e.Name == "Colored").Validity);
        Assert.Equal(Validities.Pending, items.Single(e => e.Name == "Plain").Validity);
    }

    [Fact]
    public async Task A_project_import_is_refused_for_an_archived_project_and_rejects_a_row_without_a_vehicle_identifier()
    {
        var s = await SetupAsync();

        var result = await Imported(await ImportToProject(s.Engineer, s, Op(), ProjectRow(2, new { name = "No vehicle" }), ProjectRow(3, new { name = "Fine", vin = "A1" })));
        var project = (await (await s.Admin.Browser.GetAsync("/api/catalog")).Content.ReadFromJsonAsync<CatalogView>(Json))!.Projects[0];
        await s.Admin.Browser.PatchAsync($"/api/projects/{s.ProjectId}", new { opId = Op(), archived = true, baseVersion = project.Version });

        Assert.Equal(("invalid", "vin"), (result.Rows[0].Status, result.Rows[0].Field));
        Assert.Equal(1, result.Created);
        Assert.Equal("archived", await CodeAsync(await ImportToProject(s.Engineer, s, Op(), ProjectRow(2, new { name = "Late", vin = "A1" }))));
    }

    private async Task<(string ProjectId, string CategoryId)> ExtraProjectAsync(Setup s, string name)
    {
        var project = await (await s.Admin.Browser.PostAsync("/api/projects", new { opId = Op(), name })).Content.ReadFromJsonAsync<ProjectView>(Json);
        var category = await (await s.Admin.Browser.PostAsync($"/api/projects/{project!.Id}/categories", new { opId = Op(), name = "winter" })).Content.ReadFromJsonAsync<NodeView>(Json);
        return (project.Id, category!.Id);
    }

    private static Task<HttpResponseMessage> RegisterIn(Computer by, (string ProjectId, string CategoryId) where, object fields) =>
        by.Browser.PostAsync($"/api/projects/{where.ProjectId}/experiments", new { opId = Op(), categoryId = where.CategoryId, fields });

    private static async Task<ExperimentList> ListIn(Computer by, (string ProjectId, string CategoryId) where) =>
        (await (await by.Browser.GetAsync($"/api/projects/{where.ProjectId}/experiments?categoryId={where.CategoryId}")).Content.ReadFromJsonAsync<ExperimentList>(Json))!;

    private static async Task<CacheReport> CacheAsync(Computer by) =>
        (await (await by.Browser.GetAsync("/api/cache")).Content.ReadFromJsonAsync<CacheReport>(Json))!;

    private async Task FillProjectAsync(Setup s, (string ProjectId, string CategoryId) where, string prefix, int count)
    {
        for (var i = 1; i <= count; i++)
        {
            await Created(await RegisterIn(s.Engineer, where, Fields(s.EngineerId, $"{prefix} {i}", vin: $"LVSHCAMB1CE0{i:D5}")));
        }
    }

    // Index use is ordered by the clock, which stands still in tests unless it is moved.
    private static void Tick(Computer by) =>
        ((MutableTimeProvider)by.Services.GetRequiredService<TimeProvider>()).Advance(TimeSpan.FromMinutes(1));

    [Fact]
    public async Task The_index_is_kept_within_its_budget_by_dropping_the_project_used_longest_ago_and_rebuilt_when_it_is_opened_again()
    {
        var s = await SetupAsync();
        var first = (s.ProjectId, s.CategoryId);
        var second = await ExtraProjectAsync(s, "byd02");
        var third = await ExtraProjectAsync(s, "byd03");
        await FillProjectAsync(s, first, "one", 4);
        await FillProjectAsync(s, second, "two", 4);
        await FillProjectAsync(s, third, "three", 4);
        Tick(s.Engineer);
        await ListIn(s.Engineer, second);
        Tick(s.Engineer);
        await ListIn(s.Engineer, third);
        var measured = await CacheAsync(s.Engineer);
        Assert.False(measured.OverBudget);
        Assert.Equal(3, measured.Projects.Count);
        Assert.All(measured.Projects, p => Assert.Equal(4, p.Tests));
        Assert.Equal(measured.Projects.Sum(p => p.Bytes), measured.IndexBytes);

        // Room for any two of the projects, not for all three. The first one was used longest ago.
        s.Engineer.Services.GetRequiredService<CacheBudget>().BudgetBytes = measured.IndexBytes - measured.Projects.Min(p => p.Bytes) + 50;
        Tick(s.Engineer);
        await ListIn(s.Engineer, third);
        var afterThird = await CacheAsync(s.Engineer);

        Assert.DoesNotContain(afterThird.Projects, p => p.ProjectId == first.ProjectId);
        Assert.Contains(afterThird.Projects, p => p.ProjectId == second.ProjectId);
        Assert.Contains(afterThird.Projects, p => p.ProjectId == third.ProjectId);
        Assert.True(afterThird.IndexBytes <= afterThird.BudgetBytes);

        // Opening the dropped project again rebuilds it from the shared drive; now the second one is the oldest.
        Tick(s.Engineer);
        var again = await ListIn(s.Engineer, first);
        var afterFirst = await CacheAsync(s.Engineer);

        Assert.Equal(4, again.Total);
        Assert.False(again.Stale);
        Assert.Contains(afterFirst.Projects, p => p.ProjectId == first.ProjectId);
        Assert.DoesNotContain(afterFirst.Projects, p => p.ProjectId == second.ProjectId);
        Assert.True(afterFirst.IndexBytes <= afterFirst.BudgetBytes);
    }
    [Fact]
    public async Task A_registration_saved_offline_survives_the_index_being_dropped_and_publishes_when_the_drive_is_back()
    {
        var s = await SetupAsync();
        var first = (s.ProjectId, s.CategoryId);
        var second = await ExtraProjectAsync(s, "byd02");
        await FillProjectAsync(s, second, "two", 2);
        await ListIn(s.Engineer, second);
        var hidden = _share.Path + "-offline";
        Directory.Move(_share.Path, hidden);
        try
        {
            await Created(await RegisterIn(s.Engineer, second, Fields(s.EngineerId, "saved in the field", vin: "LVSHCAMB1CE099999")));
        }
        finally
        {
            Directory.Move(hidden, _share.Path);
        }
        var budget = s.Engineer.Services.GetRequiredService<CacheBudget>();
        budget.BudgetBytes = 1;
        var draftBytes = (await CacheAsync(s.Engineer)).DraftBytes;

        await ListIn(s.Engineer, first);
        var report = await CacheAsync(s.Engineer);
        var waiting = await ListIn(s.Engineer, second);

        Assert.DoesNotContain(report.Projects, p => p.ProjectId == second.ProjectId);
        Assert.Equal(draftBytes, report.DraftBytes);
        Assert.Contains(waiting.Items, e => e.Name == "saved in the field" && e.SyncState != "synced");
        Assert.Equal(3, waiting.Total);
        budget.BudgetBytes = CacheBudget.DefaultBudgetBytes;

        var run = await s.Engineer.Services.GetRequiredService<SyncEngine>().RunAsync();

        Assert.Equal(1, run.Published);
        Assert.Equal(3, (await ListIn(s.Other, second)).Total);
    }

    [Fact]
    public async Task One_project_larger_than_the_budget_is_kept_and_reported_over_budget_instead_of_failing()
    {
        var s = await SetupAsync();
        await FillProjectAsync(s, (s.ProjectId, s.CategoryId), "big", 3);
        s.Engineer.Services.GetRequiredService<CacheBudget>().BudgetBytes = 1;

        var list = await ListIn(s.Engineer, (s.ProjectId, s.CategoryId));
        var report = await CacheAsync(s.Engineer);

        Assert.Equal(3, list.Total);
        Assert.True(report.OverBudget);
        Assert.Equal(3, Assert.Single(report.Projects).Tests);
        Assert.True(report.DatabaseFileBytes > 0);
    }
}
