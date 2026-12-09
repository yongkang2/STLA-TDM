using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using StlaTdm.Api.Features.Catalog;

namespace StlaTdm.Api.Tests;

public class CatalogTests : IDisposable
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    private readonly TempDirectory _share = new();
    private readonly List<Computer> _computers = [];

    private async Task<(Computer Admin, Computer Engineer)> TeamAsync()
    {
        var admin = await Computer.StartAsync("Admin Ada", _share.Path);
        _computers.Add(admin);
        await admin.CreateTeamAsync();
        var engineer = await Computer.StartAsync("Engineer Eve", _share.Path);
        _computers.Add(engineer);
        await engineer.JoinAsync();
        await admin.ApproveAsync(Assert.Single(await admin.RequestsAsync()));
        return (admin, engineer);
    }

    private static string NewOp() => Guid.NewGuid().ToString("N");

    private static async Task<ProjectView> CreateProjectAsync(Computer by, string name, string? opId = null)
    {
        var response = await by.Browser.PostAsync("/api/projects", new { opId = opId ?? NewOp(), name });
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<ProjectView>(Json))!;
    }

    private static async Task<CatalogView> CatalogAsync(Computer by) =>
        (await (await by.Browser.GetAsync("/api/catalog")).Content.ReadFromJsonAsync<CatalogView>(Json))!;

    private static async Task<string?> CodeAsync(HttpResponseMessage response) =>
        (await response.Content.ReadFromJsonAsync<ApiErrorBody>())?.Code;

    private static Task<HttpResponseMessage> Change(Computer by, string url, object body) => by.Browser.PatchAsync(url, body);

    public void Dispose()
    {
        foreach (var computer in _computers)
        {
            computer.Dispose();
        }
        _share.Dispose();
    }

    [Fact]
    public async Task A_vehicle_created_by_one_engineer_is_seen_by_another_and_gets_its_folders()
    {
        var (admin, engineer) = await TeamAsync();

        var project = await CreateProjectAsync(engineer, "byd01");
        var seenByAdmin = await CatalogAsync(admin);

        Assert.Equal("byd01", Assert.Single(seenByAdmin.Projects).Name);
        Assert.Equal(project.Id, seenByAdmin.Projects[0].Id);
        Assert.True(Directory.Exists(Path.Combine(_share.Path, "byd01", "tests")));
        Assert.True(Directory.Exists(Path.Combine(_share.Path, "byd01", "resources")));
    }

    [Fact]
    public async Task Project_descriptions_survive_a_restart_and_a_rename()
    {
        using var profile = new TempDirectory();
        const string description = "Cold-start calibration\n冬季验证";
        var opId = NewOp();
        string id;
        using (var factory = new ApiFactory(profile))
        {
            var browser = new TestBrowser(factory);
            await browser.RegisterAsync("owner");
            await browser.LoginAsync("owner");
            (await browser.PutAsync("/api/workspace", new { sharedPath = _share.Path })).EnsureSuccessStatusCode();
            (await browser.PostAsync("/api/team/create")).EnsureSuccessStatusCode();
            var request = new { opId, name = "Winter", description = "  " + description + "  " };
            var first = (await (await browser.PostAsync("/api/projects", request)).Content.ReadFromJsonAsync<ProjectView>(Json))!;
            var retry = (await (await browser.PostAsync("/api/projects", request)).Content.ReadFromJsonAsync<ProjectView>(Json))!;
            Assert.Equal(description, first.Description);
            Assert.Equal((first.Id, description), (retry.Id, retry.Description));
            id = first.Id;
            (await browser.PostAsync("/api/projects", new { opId = NewOp(), name = "Plain" })).EnsureSuccessStatusCode();
        }

        using var reopened = new ApiFactory(profile);
        var again = new TestBrowser(reopened);
        await again.LoginAsync("owner");
        var catalog = (await (await again.GetAsync("/api/catalog")).Content.ReadFromJsonAsync<CatalogView>(Json))!;
        Assert.Equal(description, catalog.Projects.Single(p => p.Id == id).Description);
        Assert.Equal("", catalog.Projects.Single(p => p.Name == "Plain").Description);
        (await again.PatchAsync($"/api/projects/{id}", new { opId = NewOp(), name = "Renamed", baseVersion = 1 })).EnsureSuccessStatusCode();
        var after = (await (await again.GetAsync("/api/catalog")).Content.ReadFromJsonAsync<CatalogView>(Json))!;
        var project = after.Projects.Single(p => p.Id == id);
        Assert.Equal(("Renamed", description, "Winter"), (project.Name, project.Description, project.DirectoryName));
    }

    [Fact]
    public async Task Project_edits_publish_metadata_atomically_and_legacy_renames_keep_it()
    {
        var (admin, engineer) = await TeamAsync();
        var created = await engineer.Browser.PostAsync("/api/projects", new { opId = NewOp(), name = "Winter", description = "Initial", icon = "cold" });
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var first = (await created.Content.ReadFromJsonAsync<ProjectView>(Json))!;
        var url = $"/api/projects/{first.Id}";
        Assert.Equal("cold", first.Icon);
        Assert.Equal(HttpStatusCode.BadRequest,
            (await Change(admin, url, new { opId = NewOp(), details = new { icon = "custom" }, baseVersion = 1 })).StatusCode);

        var edit = new { opId = NewOp(), name = "Winter calibration", details = new { description = "  Revised  ", icon = "calibration" }, baseVersion = 1 };
        Assert.Equal(HttpStatusCode.Forbidden, (await Change(engineer, url, edit)).StatusCode);
        (await Change(admin, url, edit)).EnsureSuccessStatusCode();
        (await Change(admin, url, edit)).EnsureSuccessStatusCode();
        var updated = Assert.Single((await CatalogAsync(engineer)).Projects);
        Assert.Equal(("Winter calibration", "Revised", "calibration", "Winter", 2),
            (updated.Name, updated.Description, updated.Icon, updated.DirectoryName, updated.Version));

        var stale = await Change(admin, url, new { opId = NewOp(), details = new { description = "Stale", icon = "heat" }, baseVersion = 1 });
        Assert.Equal("version-conflict", await CodeAsync(stale));
        (await Change(admin, url, new { opId = NewOp(), name = "Legacy rename", baseVersion = 2 })).EnsureSuccessStatusCode();
        var legacy = Assert.Single((await CatalogAsync(engineer)).Projects);
        Assert.Equal(("Legacy rename", "Revised", "calibration"), (legacy.Name, legacy.Description, legacy.Icon));

        (await Change(admin, url, new { opId = NewOp(), details = new { description = "", icon = "folder" }, baseVersion = 3 })).EnsureSuccessStatusCode();
        var cleared = Assert.Single((await CatalogAsync(engineer)).Projects);
        Assert.Equal(("", "folder", first.Id, first.DirectoryName), (cleared.Description, cleared.Icon, cleared.Id, cleared.DirectoryName));
    }

    [Fact]
    public async Task Two_vehicles_keep_separate_trees_with_Chinese_and_spaced_names_on_disk()
    {
        var (admin, _) = await TeamAsync();
        var first = await CreateProjectAsync(admin, "byd01");
        var second = await CreateProjectAsync(admin, "link08");

        var fighter = await (await admin.Browser.PostAsync($"/api/projects/{first.Id}/categories", new { opId = NewOp(), name = "fighter" })).Content.ReadFromJsonAsync<NodeView>(Json);
        var winter = await (await admin.Browser.PostAsync($"/api/projects/{first.Id}/categories", new { opId = NewOp(), name = "2026 冬试", parentId = fighter!.Id })).Content.ReadFromJsonAsync<NodeView>(Json);
        await admin.Browser.PostAsync($"/api/projects/{first.Id}/resource-folders", new { opId = NewOp(), name = "操作说明" });

        Assert.True(Directory.Exists(Path.Combine(_share.Path, "byd01", "tests", "fighter", "2026 冬试")));
        Assert.True(Directory.Exists(Path.Combine(_share.Path, "byd01", "resources", "操作说明")));
        var catalog = await CatalogAsync(admin);
        Assert.Equal(["byd01", "link08"], catalog.Projects.Select(p => p.Name));
        Assert.Equal(2, catalog.Projects[0].Categories.Count);
        Assert.Equal(fighter.Id, catalog.Projects[0].Categories.Single(c => c.Id == winter!.Id).ParentId);
        Assert.Empty(catalog.Projects.Single(p => p.Id == second.Id).Categories);
    }

    [Fact]
    public async Task Approved_members_create_unlimited_nested_resource_folders_with_sibling_names_and_idempotent_retries()
    {
        var (admin, engineer) = await TeamAsync();
        var project = await CreateProjectAsync(admin, "materials");
        var other = await CreateProjectAsync(admin, "other");
        var url = $"/api/projects/{project.Id}/resource-folders";
        string? parentId = null;
        NodeView? root = null;
        for (var depth = 0; depth < 6; depth++)
        {
            var opId = NewOp();
            var response = await engineer.Browser.PostAsync(url, new { opId, name = "资料 folder", parentId });
            Assert.Equal(HttpStatusCode.Created, response.StatusCode);
            var folder = (await response.Content.ReadFromJsonAsync<NodeView>(Json))!;
            Assert.Equal(parentId, folder.ParentId);
            var retry = await engineer.Browser.PostAsync(url, new { opId, name = "资料 folder", parentId });
            Assert.Equal(folder.Id, (await retry.Content.ReadFromJsonAsync<NodeView>(Json))!.Id);
            root ??= folder;
            parentId = folder.Id;
        }
        var seen = (await CatalogAsync(admin)).Projects.Single(p => p.Id == project.Id).Folders;
        Assert.Equal(7, seen.Count);
        Assert.Equal(7, seen.Select(f => f.DirectoryName).Distinct(StringComparer.OrdinalIgnoreCase).Count());
        var duplicate = await engineer.Browser.PostAsync(url, new { name = "资料 FOLDER", parentId });
        Assert.Equal(HttpStatusCode.Created, duplicate.StatusCode);
        var twice = await engineer.Browser.PostAsync(url, new { name = "资料 folder", parentId });
        Assert.Equal(ErrorCodes.NameConflict, await CodeAsync(twice));
        var crossProject = await engineer.Browser.PostAsync($"/api/projects/{other.Id}/resource-folders", new { name = "child", parentId });
        Assert.Equal(HttpStatusCode.NotFound, crossProject.StatusCode);
        await admin.Browser.PatchAsync(url + "/" + root!.Id, new { archived = true, baseVersion = root.Version });
        var archived = await engineer.Browser.PostAsync(url, new { name = "blocked", parentId });
        Assert.Equal(ErrorCodes.Archived, await CodeAsync(archived));
    }

    [Theory]
    [InlineData("a|b")]
    [InlineData("CON")]
    [InlineData("trailing.")]
    [InlineData("   ")]
    public async Task Names_that_Windows_would_refuse_are_rejected(string name)
    {
        var (admin, _) = await TeamAsync();

        var response = await admin.Browser.PostAsync("/api/projects", new { opId = NewOp(), name });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(ErrorCodes.NameInvalid, await CodeAsync(response));
    }

    [Fact]
    public async Task A_sibling_with_the_same_name_ignoring_case_is_a_conflict_but_other_parents_may_reuse_it()
    {
        var (admin, _) = await TeamAsync();
        var project = await CreateProjectAsync(admin, "byd01");
        var a = await (await admin.Browser.PostAsync($"/api/projects/{project.Id}/categories", new { opId = NewOp(), name = "Winter" })).Content.ReadFromJsonAsync<NodeView>(Json);

        var duplicate = await admin.Browser.PostAsync($"/api/projects/{project.Id}/categories", new { opId = NewOp(), name = "winter" });
        var underOther = await admin.Browser.PostAsync($"/api/projects/{project.Id}/categories", new { opId = NewOp(), name = "winter", parentId = a!.Id });
        var again = await admin.Browser.PostAsync("/api/projects", new { opId = NewOp(), name = "BYD01" });

        Assert.Equal(ErrorCodes.NameConflict, await CodeAsync(duplicate));
        Assert.Equal(HttpStatusCode.Created, underOther.StatusCode);
        Assert.Equal(ErrorCodes.NameConflict, await CodeAsync(again));
    }

    [Fact]
    public async Task Renaming_changes_the_display_name_only_and_a_new_vehicle_may_reuse_the_old_name()
    {
        var (admin, _) = await TeamAsync();
        var project = await CreateProjectAsync(admin, "byd01");

        var renamed = await Change(admin, $"/api/projects/{project.Id}", new { opId = NewOp(), name = "BYD 01", baseVersion = project.Version });
        var reuse = await CreateProjectAsync(admin, "byd01");
        var catalog = await CatalogAsync(admin);

        Assert.Equal(HttpStatusCode.NoContent, renamed.StatusCode);
        var original = catalog.Projects.Single(p => p.Id == project.Id);
        Assert.Equal("BYD 01", original.Name);
        Assert.Equal("byd01", original.DirectoryName);
        Assert.True(Directory.Exists(Path.Combine(_share.Path, "byd01", "tests")));
        Assert.StartsWith("byd01~", reuse.DirectoryName);
        Assert.True(Directory.Exists(Path.Combine(_share.Path, reuse.DirectoryName, "tests")));
    }

    [Fact]
    public async Task Only_administrators_rename_or_archive()
    {
        var (admin, engineer) = await TeamAsync();
        var project = await CreateProjectAsync(engineer, "byd01");

        var rename = await Change(engineer, $"/api/projects/{project.Id}", new { opId = NewOp(), name = "x", baseVersion = 1 });
        var archive = await Change(engineer, $"/api/projects/{project.Id}", new { opId = NewOp(), archived = true, baseVersion = 1 });

        Assert.Equal(HttpStatusCode.Forbidden, rename.StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, archive.StatusCode);
        Assert.Equal("byd01", (await CatalogAsync(admin)).Projects[0].Name);
    }

    [Fact]
    public async Task Two_edits_from_the_same_version_conflict_and_the_second_changes_nothing()
    {
        var (admin, _) = await TeamAsync();
        var project = await CreateProjectAsync(admin, "byd01");
        await Change(admin, $"/api/projects/{project.Id}", new { opId = NewOp(), name = "first", baseVersion = 1 });

        var stale = await Change(admin, $"/api/projects/{project.Id}", new { opId = NewOp(), name = "second", baseVersion = 1 });

        Assert.Equal(HttpStatusCode.Conflict, stale.StatusCode);
        Assert.Equal(ErrorCodes.VersionConflict, await CodeAsync(stale));
        Assert.Equal("first", (await CatalogAsync(admin)).Projects[0].Name);
    }

    [Fact]
    public async Task An_archived_vehicle_stays_visible_and_accepts_no_new_categories_until_restored()
    {
        var (admin, _) = await TeamAsync();
        var project = await CreateProjectAsync(admin, "byd01");

        await Change(admin, $"/api/projects/{project.Id}", new { opId = NewOp(), archived = true, baseVersion = 1 });
        var blocked = await admin.Browser.PostAsync($"/api/projects/{project.Id}/categories", new { opId = NewOp(), name = "winter" });
        await Change(admin, $"/api/projects/{project.Id}", new { opId = NewOp(), archived = false, baseVersion = 2 });
        var allowed = await admin.Browser.PostAsync($"/api/projects/{project.Id}/categories", new { opId = NewOp(), name = "winter" });

        Assert.Equal(ErrorCodes.Archived, await CodeAsync(blocked));
        Assert.Equal(HttpStatusCode.Created, allowed.StatusCode);
    }

    [Fact]
    public async Task A_computer_that_is_not_approved_cannot_read_or_change_the_catalog()
    {
        var admin = await Computer.StartAsync("Admin Ada", _share.Path);
        _computers.Add(admin);
        await admin.CreateTeamAsync();
        var newcomer = await Computer.StartAsync("Newcomer Nia", _share.Path);
        _computers.Add(newcomer);
        await newcomer.JoinAsync();

        Assert.Equal(HttpStatusCode.Forbidden, (await newcomer.Browser.GetAsync("/api/catalog")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await newcomer.Browser.PostAsync("/api/projects", new { name = "x" })).StatusCode);
    }

    [Fact]
    public async Task Retrying_the_same_operation_never_creates_a_second_vehicle()
    {
        var (admin, _) = await TeamAsync();
        var op = NewOp();

        var first = await CreateProjectAsync(admin, "byd01", op);
        var second = await CreateProjectAsync(admin, "byd01", op);

        Assert.Equal(first.Id, second.Id);
        Assert.Single((await CatalogAsync(admin)).Projects);
    }

    [Fact]
    public async Task Simultaneous_creations_from_two_computers_both_land_and_a_same_name_race_has_one_winner()
    {
        var (admin, engineer) = await TeamAsync();

        var different = await Task.WhenAll(CreateProjectAsync(admin, "alpha"), CreateProjectAsync(engineer, "beta"));
        var race = await Task.WhenAll(
            admin.Browser.PostAsync("/api/projects", new { opId = NewOp(), name = "same" }),
            engineer.Browser.PostAsync("/api/projects", new { opId = NewOp(), name = "same" }));

        Assert.Equal(2, different.Length);
        Assert.Equal(1, race.Count(r => r.StatusCode == HttpStatusCode.Created));
        Assert.Equal(1, race.Count(r => r.StatusCode == HttpStatusCode.Conflict));
        Assert.Equal(["alpha", "beta", "same"], (await CatalogAsync(admin)).Projects.Select(p => p.Name));
    }

    [Fact]
    public async Task When_the_drive_is_away_the_last_catalog_is_shown_as_stale()
    {
        var (admin, engineer) = await TeamAsync();
        await CreateProjectAsync(admin, "byd01");
        Assert.False((await CatalogAsync(engineer)).Stale);

        var hidden = _share.Path + "-offline";
        Directory.Move(_share.Path, hidden);
        var offline = await CatalogAsync(engineer);
        Directory.Move(hidden, _share.Path);

        Assert.True(offline.Stale);
        Assert.Equal("byd01", Assert.Single(offline.Projects).Name);
    }

    [Fact]
    public async Task A_change_file_altered_after_publishing_is_detected()
    {
        var (admin, engineer) = await TeamAsync();
        await CreateProjectAsync(admin, "byd01");
        var changes = Directory.GetFiles(Path.Combine(_share.Path, ".stla-tdm", "catalog", "changes"), "*.json").Single();
        File.WriteAllText(changes, File.ReadAllText(changes).Replace("byd01", "tampered"));

        var response = await engineer.Browser.GetAsync("/api/catalog");

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        Assert.Equal(ErrorCodes.LogCorrupt, await CodeAsync(response));
    }
}
