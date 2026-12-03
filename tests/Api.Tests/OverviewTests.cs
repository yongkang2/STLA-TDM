using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using StlaTdm.Api.Features.Catalog;
using StlaTdm.Api.Features.Experiments;
using StlaTdm.Api.Features.Overview;

namespace StlaTdm.Api.Tests;

// The overview calendar's daily activity is derived from the published project logs, so these tests drive the real operations.
public class OverviewTests : IDisposable
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    private readonly TempDirectory _share = new();
    private readonly List<Computer> _computers = [];

    private sealed record Ctx(Computer Admin, Computer Engineer, Computer Colleague, string ProjectId, string OtherProjectId);

    private static string Op() => Guid.NewGuid().ToString("N");

    private async Task<Computer> JoinAsync(string name, Computer admin)
    {
        var computer = await Computer.StartAsync(name, _share.Path);
        _computers.Add(computer);
        await computer.JoinAsync();
        await admin.ApproveAsync(Assert.Single(await admin.RequestsAsync()));
        return computer;
    }

    private async Task<Ctx> SetupAsync()
    {
        var admin = await Computer.StartAsync("Admin Ada", _share.Path);
        _computers.Add(admin);
        await admin.CreateTeamAsync();
        var engineer = await JoinAsync("Engineer Eve", admin);
        var colleague = await JoinAsync("Colleague Cal", admin);
        var project = await CreateProjectAsync(admin, "STLA_m");
        var other = await CreateProjectAsync(admin, "byd01");
        return new Ctx(admin, engineer, colleague, project.Id, other.Id);
    }

    private static async Task<ProjectView> CreateProjectAsync(Computer by, string name) =>
        (await (await by.Browser.PostAsync("/api/projects", new { opId = Op(), name })).Content.ReadFromJsonAsync<ProjectView>(Json))!;

    private static async Task<ExperimentView> RegisterAsync(Computer by, string projectId, string vehicle, string name)
    {
        var response = await by.Browser.PostAsync($"/api/projects/{projectId}/experiments", new { opId = Op(), fields = new { vin = vehicle, name } });
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<ExperimentView>(Json))!;
    }

    private static async Task<OverviewActivity> ActivityAsync(Computer by, string? projectId = null, int fromDays = -1, int toDays = 1)
    {
        var from = Uri.EscapeDataString(DateTimeOffset.UtcNow.AddDays(fromDays).ToString("O"));
        var to = Uri.EscapeDataString(DateTimeOffset.UtcNow.AddDays(toDays).ToString("O"));
        var response = await by.Browser.GetAsync($"/api/overview/activity?from={from}&to={to}" + (projectId is null ? "" : "&projectId=" + projectId));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<OverviewActivity>(Json))!;
    }

    [Fact]
    public async Task Registration_edit_and_validity_changes_become_activity_with_their_actor_and_record()
    {
        var c = await SetupAsync();
        var record = await RegisterAsync(c.Engineer, c.ProjectId, "A1", "Cold start");
        (await c.Colleague.Browser.PutAsync($"/api/projects/{c.ProjectId}/experiments/{record.Id}",
            new { opId = Op(), baseVersion = 1, fields = new { vin = "A1", name = "Cold start", comment = "Door open" } })).EnsureSuccessStatusCode();
        (await c.Engineer.Browser.PostAsync($"/api/projects/{c.ProjectId}/experiments/{record.Id}/validity",
            new { opId = Op(), baseVersion = 2, validity = "valid" })).EnsureSuccessStatusCode();

        var activity = await ActivityAsync(c.Admin);

        Assert.False(activity.Stale);
        Assert.Equal(["validity", "edited", "registered"], activity.Items.Select(i => i.Kind));
        var registered = activity.Items[2];
        Assert.Equal("Engineer Eve", registered.ActorName);
        Assert.Equal(c.ProjectId, registered.ProjectId);
        Assert.Equal("STLA_m", registered.ProjectName);
        Assert.Equal(record.Id, registered.RecordId);
        Assert.Equal("A1", registered.Vin);
        Assert.Equal("Cold start", registered.RecordName);
        var edited = activity.Items[1];
        Assert.Equal("Colleague Cal", edited.ActorName);
        Assert.Equal(["comment"], edited.Fields);
        Assert.Equal("valid", activity.Items[0].Validity);
    }

    [Fact]
    public async Task Only_activity_inside_the_requested_window_and_project_is_returned()
    {
        var c = await SetupAsync();
        await RegisterAsync(c.Engineer, c.ProjectId, "A1", "Cold start");
        await RegisterAsync(c.Engineer, c.OtherProjectId, "B2", "Hot soak");

        Assert.Equal(2, (await ActivityAsync(c.Admin)).Items.Count);
        var scoped = Assert.Single((await ActivityAsync(c.Admin, c.OtherProjectId)).Items);
        Assert.Equal("Hot soak", scoped.RecordName);
        Assert.Empty((await ActivityAsync(c.Admin, fromDays: -10, toDays: -5)).Items);
        Assert.Empty((await ActivityAsync(c.Admin, fromDays: 5, toDays: 10)).Items);
    }

    [Fact]
    public async Task An_original_uploaded_to_a_record_or_a_folder_is_activity_that_points_at_its_source()
    {
        var c = await SetupAsync();
        var record = await RegisterAsync(c.Engineer, c.ProjectId, "A1", "Cold start");
        var folder = (await (await c.Admin.Browser.PostAsync($"/api/projects/{c.ProjectId}/resource-folders", new { opId = Op(), name = "Test data" }))
            .Content.ReadFromJsonAsync<NodeView>(Json))!;
        var originalId = await UploadAsync(c.Engineer, new { projectId = c.ProjectId, experimentId = record.Id, name = "run.bin", kind = "file" });
        await UploadAsync(c.Engineer, new { projectId = c.ProjectId, folderId = folder.Id, name = "manual.pdf", kind = "file" });

        var uploads = (await ActivityAsync(c.Admin)).Items.Where(i => i.Kind == "uploaded").OrderBy(i => i.UploadName).ToList();

        Assert.Equal(2, uploads.Count);
        Assert.Equal(("manual.pdf", "folder", folder.Id, "Test data"), (uploads[0].UploadName, uploads[0].ParentKind, uploads[0].FolderId, uploads[0].FolderName));
        Assert.Equal(("run.bin", "experiment", record.Id), (uploads[1].UploadName, uploads[1].ParentKind, uploads[1].RecordId));
        Assert.Equal("Engineer Eve", uploads[1].ActorName);
        var all = (await ActivityAsync(c.Admin)).Items;
        Assert.Equal(3, all.Count);
        Assert.DoesNotContain(all, i => i.Kind == ActivityKinds.Edited);
        (await c.Engineer.Browser.PostAsync($"/api/projects/{c.ProjectId}/uploads/{originalId}/withdraw", new { opId = Op() })).EnsureSuccessStatusCode();
        var after = (await ActivityAsync(c.Admin)).Items;
        Assert.Equal(3, after.Count);
        Assert.DoesNotContain(after, i => i.Kind == ActivityKinds.Edited);
        Assert.Single(after, i => i.Kind == ActivityKinds.Uploaded && i.UploadItemId == originalId);
    }

    private static async Task<string> UploadAsync(Computer by, object begin)
    {
        var response = await by.Browser.PostAsync("/api/uploads", begin);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var id = (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("itemId").GetString()!;
        var data = new byte[] { 1, 2, 3 };
        (await by.Browser.PutContentAsync($"/api/uploads/{id}/files", new ByteArrayContent(data))).EnsureSuccessStatusCode();
        (await by.Browser.PostAsync($"/api/uploads/{id}/complete", new { entries = new[] { new { path = "", kind = "file", size = data.Length } } })).EnsureSuccessStatusCode();
        return id;
    }

    [Fact]
    public async Task Activity_requires_an_approved_member_and_a_valid_window_and_known_project()
    {
        var c = await SetupAsync();
        var stranger = await Computer.StartAsync("Stranger", _share.Path);
        _computers.Add(stranger);
        var window = $"from={Uri.EscapeDataString(DateTimeOffset.UtcNow.AddDays(-1).ToString("O"))}&to={Uri.EscapeDataString(DateTimeOffset.UtcNow.AddDays(1).ToString("O"))}";

        Assert.Equal(HttpStatusCode.Forbidden, (await stranger.Browser.GetAsync("/api/overview/activity?" + window)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await c.Admin.Browser.GetAsync("/api/overview/activity")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await c.Admin.Browser.GetAsync("/api/overview/activity?from=2026-01-01T00:00:00Z&to=2026-12-31T00:00:00Z")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await c.Admin.Browser.GetAsync("/api/overview/activity?projectId=missing&" + window)).StatusCode);
    }

    public void Dispose()
    {
        foreach (var computer in _computers) computer.Dispose();
        _share.Dispose();
    }
}
