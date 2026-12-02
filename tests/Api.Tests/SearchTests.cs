using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using StlaTdm.Api.Features.Catalog;
using StlaTdm.Api.Features.Experiments;
using StlaTdm.Api.Features.Search;
using StlaTdm.Api.Storage;

namespace StlaTdm.Api.Tests;

// Unified project search: records by vehicle identifier or test name, files by name, grouped, scoped, and openable.
public class SearchTests : IDisposable
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    private readonly TempDirectory _share = new();
    private readonly List<Computer> _computers = [];

    private sealed record Ctx(Computer Admin, Computer Engineer, string ProjectId, string OtherProjectId);

    private static string Op() => Guid.NewGuid().ToString("N");

    private async Task<Ctx> SetupAsync()
    {
        var admin = await Computer.StartAsync("Admin Ada", _share.Path);
        _computers.Add(admin);
        await admin.CreateTeamAsync();
        var engineer = await Computer.StartAsync("Engineer Eve", _share.Path);
        _computers.Add(engineer);
        await engineer.JoinAsync();
        await admin.ApproveAsync(Assert.Single(await admin.RequestsAsync()));
        var project = await CreateProjectAsync(admin, "STLA_m");
        var other = await CreateProjectAsync(admin, "STLA_other");
        return new Ctx(admin, engineer, project.Id, other.Id);
    }

    private static async Task<ProjectView> CreateProjectAsync(Computer by, string name) =>
        (await (await by.Browser.PostAsync("/api/projects", new { opId = Op(), name })).Content.ReadFromJsonAsync<ProjectView>(Json))!;

    private static async Task<ExperimentView> RegisterAsync(Computer by, string projectId, string vehicle, string name, string? date = null)
    {
        var response = await by.Browser.PostAsync($"/api/projects/{projectId}/experiments", new { opId = Op(), fields = new { vin = vehicle, name, testDate = date } });
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<ExperimentView>(Json))!;
    }

    private static async Task<NodeView> FolderAsync(Computer by, string projectId, string name, string? parentId = null) =>
        (await (await by.Browser.PostAsync($"/api/projects/{projectId}/resource-folders", new { opId = Op(), name, parentId })).Content.ReadFromJsonAsync<NodeView>(Json))!;

    private static async Task<string> UploadAsync(Computer by, string projectId, string? recordId, NodeView? folder, string name, byte[] data)
    {
        var begin = await by.Browser.PostAsync("/api/uploads", new { projectId, experimentId = recordId, folderId = folder?.Id, name, kind = "file" });
        Assert.Equal(HttpStatusCode.Created, begin.StatusCode);
        var id = (await begin.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("itemId").GetString()!;
        (await by.Browser.PutContentAsync($"/api/uploads/{id}/files", new ByteArrayContent(data))).EnsureSuccessStatusCode();
        (await by.Browser.PostAsync($"/api/uploads/{id}/complete", new { entries = new[] { new { path = "", kind = "file", size = data.Length } } })).EnsureSuccessStatusCode();
        return id;
    }

    private static async Task<string> UploadFolderAsync(Computer by, string projectId, NodeView folder, string name, string inner, byte[] data)
    {
        var begin = await by.Browser.PostAsync("/api/uploads", new { projectId, folderId = folder.Id, name, kind = "directory" });
        var id = (await begin.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("itemId").GetString()!;
        (await by.Browser.PutContentAsync($"/api/uploads/{id}/files?path={Uri.EscapeDataString(inner)}", new ByteArrayContent(data))).EnsureSuccessStatusCode();
        (await by.Browser.PostAsync($"/api/uploads/{id}/complete", new { entries = new[] { new { path = inner, kind = "file", size = data.Length } } })).EnsureSuccessStatusCode();
        return id;
    }

    private static async Task<SearchResult> SearchAsync(Computer by, string projectId, string q, string extra = "")
    {
        var response = await by.Browser.GetAsync($"/api/projects/{projectId}/search?q={Uri.EscapeDataString(q)}{extra}");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<SearchResult>(Json))!;
    }

    public void Dispose()
    {
        foreach (var computer in _computers) computer.Dispose();
        _share.Dispose();
    }

    [Fact]
    public async Task Records_are_found_by_vehicle_or_test_name_keep_repeats_apart_and_never_cross_projects()
    {
        var c = await SetupAsync();
        var first = await RegisterAsync(c.Engineer, c.ProjectId, "VIN-A1", "Cold start", "2026-03-01");
        var repeat = await RegisterAsync(c.Engineer, c.ProjectId, "VIN-B2", "Cold start", "2026-03-02");
        var again = await RegisterAsync(c.Engineer, c.ProjectId, "VIN-A1", "Cold start", "2026-03-03");
        await RegisterAsync(c.Engineer, c.ProjectId, "VIN-C3", "Hot soak", "2026-03-04");
        await RegisterAsync(c.Engineer, c.OtherProjectId, "VIN-A1", "Cold start other project", "2026-03-05");

        var byVehicle = await SearchAsync(c.Admin, c.ProjectId, "vin-a1");
        Assert.Equal([again.Id, first.Id], byVehicle.Records.Items.Select(r => r.Id).ToArray());
        Assert.Equal(2, byVehicle.Records.Total);
        Assert.Empty(byVehicle.Files.Items);

        var byName = await SearchAsync(c.Admin, c.ProjectId, "cold start");
        Assert.Equal(3, byName.Records.Total);
        Assert.Equivalent(new[] { first.Id, repeat.Id, again.Id }, byName.Records.Items.Select(r => r.Id));
        Assert.All(byName.Records.Items, r => Assert.Equal(c.ProjectId, r.ProjectId));

        var none = await SearchAsync(c.Admin, c.ProjectId, "no such thing");
        Assert.Equal((0, 0), (none.Records.Total, none.Files.Total));
    }

    [Fact]
    public async Task Files_are_found_by_name_in_records_and_nested_folders_with_their_source_and_stay_downloadable()
    {
        var c = await SetupAsync();
        var record = await RegisterAsync(c.Engineer, c.ProjectId, "VIN-A1", "Cold start", "2026-03-01");
        var twin = await RegisterAsync(c.Engineer, c.ProjectId, "VIN-A1", "Cold start", "2026-03-01");
        var capture = Enumerable.Range(0, 300).Select(i => (byte)i).ToArray();
        var original = await UploadAsync(c.Engineer, c.ProjectId, twin.Id, null, "capture-run.blf", capture);
        var root = await FolderAsync(c.Engineer, c.ProjectId, "教程");
        var nested = await FolderAsync(c.Engineer, c.ProjectId, "ECU coding", root.Id);
        var ordinary = await UploadAsync(c.Engineer, c.ProjectId, null, nested, "capture guide.pdf", [1, 2, 3]);
        var directory = await UploadFolderAsync(c.Engineer, c.ProjectId, nested, "raw set", "day 1/capture-inner.bin", [9, 9]);
        var otherFolder = await FolderAsync(c.Admin, c.OtherProjectId, "elsewhere");
        await UploadAsync(c.Admin, c.OtherProjectId, null, otherFolder, "capture other.pdf", [4]);

        var found = await SearchAsync(c.Engineer, c.ProjectId, "CAPTURE");
        Assert.Empty(found.Records.Items);
        Assert.Equal(3, found.Files.Total);
        var byId = found.Files.Items.ToDictionary(f => f.Item.ItemId);
        Assert.Equivalent(new[] { original, ordinary, directory }, byId.Keys);

        var linked = byId[original];
        Assert.Equal(("record", twin.Id, "VIN-A1", "Cold start"), (linked.Source, linked.RecordId, linked.Vin, linked.TestName));
        Assert.NotEqual(record.Id, linked.RecordId);

        var plain = byId[ordinary];
        Assert.Equal(("folder", nested.Id), (plain.Source, plain.FolderId));
        Assert.Equal(["教程", "ECU coding"], plain.FolderPath);

        Assert.Equal(["day 1/capture-inner.bin"], byId[directory].Matches);

        foreach (var hit in found.Files.Items)
        {
            var download = await c.Admin.Browser.GetAsync($"/api/projects/{c.ProjectId}/uploads/{hit.Item.ItemId}/download");
            Assert.Equal(HttpStatusCode.OK, download.StatusCode);
        }
        Assert.Equal(capture, await (await c.Admin.Browser.GetAsync($"/api/projects/{c.ProjectId}/uploads/{original}/download")).Content.ReadAsByteArrayAsync());
    }

    [Fact]
    public async Task Withdrawn_files_leave_the_results_and_each_group_pages_with_its_own_total()
    {
        var c = await SetupAsync();
        var record = await RegisterAsync(c.Engineer, c.ProjectId, "VIN-A1", "Soak test");
        var folder = await FolderAsync(c.Engineer, c.ProjectId, "logs");
        var ids = new List<string>();
        for (var i = 1; i <= 5; i++) ids.Add(await UploadAsync(c.Engineer, c.ProjectId, null, folder, $"soak-{i}.txt", [(byte)i]));
        for (var i = 2; i <= 4; i++) await RegisterAsync(c.Engineer, c.ProjectId, $"VIN-{i}", "Soak test " + i);
        (await c.Admin.Browser.PostAsync($"/api/projects/{c.ProjectId}/uploads/{ids[0]}/withdraw", new { opId = Op() })).EnsureSuccessStatusCode();

        var firstPage = await SearchAsync(c.Engineer, c.ProjectId, "soak", "&pageSize=2");
        Assert.Equal((4, 2, 1), (firstPage.Files.Total, firstPage.Files.Items.Count, firstPage.Files.Page));
        Assert.Equal((4, 2), (firstPage.Records.Total, firstPage.Records.Items.Count));
        var secondFiles = await SearchAsync(c.Engineer, c.ProjectId, "soak", "&pageSize=2&filePage=2");
        Assert.Equal((2, 2), (secondFiles.Files.Page, secondFiles.Files.Items.Count));
        Assert.Equal(1, secondFiles.Records.Page);
        var all = firstPage.Files.Items.Concat(secondFiles.Files.Items).Select(f => f.Item.ItemId).ToArray();
        Assert.Equal(4, all.Distinct().Count());
        Assert.DoesNotContain(ids[0], all);
        var secondRecords = await SearchAsync(c.Engineer, c.ProjectId, "soak", "&pageSize=2&recordPage=2");
        Assert.Equal(2, secondRecords.Records.Items.Count);
        Assert.Contains(record.Id, (await SearchAsync(c.Engineer, c.ProjectId, "soak", "&pageSize=50")).Records.Items.Select(r => r.Id));
    }

    [Fact]
    public async Task Blank_queries_unknown_projects_and_unapproved_computers_are_refused()
    {
        var c = await SetupAsync();
        Assert.Equal(HttpStatusCode.BadRequest, (await c.Engineer.Browser.GetAsync($"/api/projects/{c.ProjectId}/search?q=%20")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await c.Engineer.Browser.GetAsync($"/api/projects/{Guid.NewGuid():N}/search?q=a")).StatusCode);
        (await c.Admin.RevokeAsync(c.Engineer)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Forbidden, (await c.Engineer.Browser.GetAsync($"/api/projects/{c.ProjectId}/search?q=a")).StatusCode);
    }
}
