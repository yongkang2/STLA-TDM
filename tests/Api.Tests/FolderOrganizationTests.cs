using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using StlaTdm.Api.Features.Catalog;
using StlaTdm.Api.Features.Experiments;
using StlaTdm.Api.Features.Uploads;
using StlaTdm.Api.Storage.SharedFolder;

namespace StlaTdm.Api.Tests;

// Renaming folders and moving materials: stable identities, record links, downloads, conflicts, and readable history.
public class FolderOrganizationTests : IDisposable
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    private readonly TempDirectory _share = new();
    private readonly List<Computer> _computers = [];

    private sealed record Ctx(Computer Admin, Computer Engineer, Computer Colleague, string ProjectId);

    private static string Op() => Guid.NewGuid().ToString("N");

    private async Task<Ctx> SetupAsync()
    {
        var admin = await Computer.StartAsync("Admin Ada", _share.Path);
        _computers.Add(admin);
        await admin.CreateTeamAsync();
        var engineer = await JoinAsync("Engineer Eve", admin);
        var colleague = await JoinAsync("Colleague Cal", admin);
        var project = (await (await admin.Browser.PostAsync("/api/projects", new { opId = Op(), name = "STLA_m" })).Content.ReadFromJsonAsync<ProjectView>(Json))!;
        return new Ctx(admin, engineer, colleague, project.Id);
    }

    private async Task<Computer> JoinAsync(string name, Computer admin)
    {
        var computer = await Computer.StartAsync(name, _share.Path);
        _computers.Add(computer);
        await computer.JoinAsync();
        await admin.ApproveAsync(Assert.Single(await admin.RequestsAsync()));
        return computer;
    }

    private static async Task<NodeView> FolderAsync(Computer by, Ctx c, string name, string? parentId = null)
    {
        var response = await by.Browser.PostAsync($"/api/projects/{c.ProjectId}/resource-folders", new { opId = Op(), name, parentId });
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<NodeView>(Json))!;
    }

    private static async Task<List<NodeView>> FoldersAsync(Computer by, Ctx c) =>
        (await (await by.Browser.GetAsync("/api/catalog")).Content.ReadFromJsonAsync<CatalogView>(Json))!.Projects.Single(p => p.Id == c.ProjectId).Folders;

    private static async Task<string?> CodeAsync(HttpResponseMessage response) => (await response.Content.ReadFromJsonAsync<ApiErrorBody>())?.Code;

    private static Task<HttpResponseMessage> Rename(Computer by, Ctx c, NodeView folder, string name) =>
        by.Browser.PatchAsync($"/api/projects/{c.ProjectId}/resource-folders/{folder.Id}", new { opId = Op(), name, baseVersion = folder.Version });

    private static async Task<NodeView> CurrentAsync(Computer by, Ctx c, NodeView folder) => (await FoldersAsync(by, c)).Single(f => f.Id == folder.Id);

    private static async Task<HttpResponseMessage> MoveFolderAsync(Computer by, Ctx c, NodeView folder, string? parentId) =>
        await by.Browser.PostAsync($"/api/projects/{c.ProjectId}/resource-folders/{folder.Id}/move", new { opId = Op(), parentId, baseVersion = (await CurrentAsync(by, c, folder)).Version });

    private static Task<HttpResponseMessage> MoveMaterial(Computer by, Ctx c, string itemId, string folderId) =>
        by.Browser.PostAsync($"/api/projects/{c.ProjectId}/uploads/{itemId}/move", new { opId = Op(), folderId });

    private static byte[] Bytes(int length, int seed)
    {
        var bytes = new byte[length];
        new Random(seed).NextBytes(bytes);
        return bytes;
    }

    private static async Task<string> UploadAsync(Computer by, Ctx c, string target, bool toRecord, string name, byte[] data)
    {
        var response = await by.Browser.PostAsync("/api/uploads", toRecord
            ? new { projectId = c.ProjectId, experimentId = target, name, kind = "file" }
            : (object)new { projectId = c.ProjectId, folderId = target, name, kind = "file" });
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var id = (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("itemId").GetString()!;
        (await by.Browser.PutContentAsync($"/api/uploads/{id}/files", new ByteArrayContent(data))).EnsureSuccessStatusCode();
        (await by.Browser.PostAsync($"/api/uploads/{id}/complete", new { entries = new[] { new { path = "", kind = "file", size = data.Length } } })).EnsureSuccessStatusCode();
        return id;
    }

    private static async Task<byte[]> DownloadAsync(Computer by, Ctx c, string itemId)
    {
        var response = await by.Browser.GetAsync($"/api/projects/{c.ProjectId}/uploads/{itemId}/download");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return await response.Content.ReadAsByteArrayAsync();
    }

    private static async Task<List<UploadItemView>> FolderItemsAsync(Computer by, Ctx c, NodeView folder) =>
        (await (await by.Browser.GetAsync($"/api/projects/{c.ProjectId}/resource-folders/{folder.Id}/uploads")).Content.ReadFromJsonAsync<List<UploadItemView>>(Json))!;

    private string OriginalPath(NodeView folder, string itemId, string name) =>
        Path.Combine(_share.Path, "STLA_m", "resources", folder.DirectoryName, "upload-" + itemId, name);

    private static async Task<List<OrganizationEntry>> HistoryAsync(Computer by, Ctx c)
    {
        var response = await by.Browser.GetAsync($"/api/projects/{c.ProjectId}/organization-history");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<List<OrganizationEntry>>(Json))!;
    }

    public void Dispose()
    {
        foreach (var computer in _computers) computer.Dispose();
        _share.Dispose();
    }

    [Fact]
    public async Task Any_approved_member_renames_a_folder_keeping_its_identity_and_the_history_shows_who_when_and_the_old_and_new_names()
    {
        var c = await SetupAsync();
        var parent = await FolderAsync(c.Admin, c, "ECU coding");
        var child = await FolderAsync(c.Admin, c, "day 1", parent.Id);

        var renamed = await Rename(c.Engineer, c, parent, "ECU 编码 files");
        var archive = await c.Engineer.Browser.PatchAsync($"/api/projects/{c.ProjectId}/resource-folders/{child.Id}", new { opId = Op(), archived = true, baseVersion = child.Version });

        Assert.Equal(HttpStatusCode.NoContent, renamed.StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, archive.StatusCode);
        var seen = (await FoldersAsync(c.Colleague, c)).ToDictionary(f => f.Id);
        Assert.Equal("ECU 编码 files", seen[parent.Id].Name);
        Assert.Equal(parent.DirectoryName, seen[parent.Id].DirectoryName);
        Assert.Equal(parent.Id, seen[child.Id].ParentId);
        Assert.True(Directory.Exists(Path.Combine(_share.Path, "STLA_m", "resources", parent.DirectoryName)));

        var history = await HistoryAsync(c.Colleague, c);
        var entry = Assert.Single(history, h => h.Kind == OrganizationKinds.FolderRenamed);
        Assert.Equal(("Engineer Eve", parent.Id, "ECU coding", "ECU 编码 files"), (entry.ActorName, entry.SubjectId, string.Join("/", entry.From), string.Join("/", entry.To)));
        Assert.True(Math.Abs((DateTimeOffset.UtcNow - entry.At).TotalMinutes) < 5);
        Assert.Equal(2, history.Count(h => h.Kind == OrganizationKinds.FolderCreated));
    }

    [Fact]
    public async Task Moving_a_folder_changes_only_its_logical_place_so_nested_materials_stay_downloadable_and_history_shows_both_locations()
    {
        var c = await SetupAsync();
        var coding = await FolderAsync(c.Admin, c, "ECU coding");
        var archive = await FolderAsync(c.Admin, c, "Archive");
        var day = await FolderAsync(c.Admin, c, "day 1", coding.Id);
        var data = Bytes(150_000, 7);
        var itemId = await UploadAsync(c.Engineer, c, day.Id, false, "capture 1.blf", data);

        var moved = await MoveFolderAsync(c.Colleague, c, coding, archive.Id);
        var folders = (await FoldersAsync(c.Admin, c)).ToDictionary(f => f.Id);

        Assert.Equal(HttpStatusCode.NoContent, moved.StatusCode);
        Assert.Equal(archive.Id, folders[coding.Id].ParentId);
        Assert.Equal(coding.DirectoryName, folders[coding.Id].DirectoryName);
        Assert.Equal(coding.Id, folders[day.Id].ParentId);
        Assert.Equal(data, await DownloadAsync(c.Admin, c, itemId));
        Assert.Equal(data, await File.ReadAllBytesAsync(OriginalPath(day, itemId, "capture 1.blf")));
        Assert.Equal(itemId, Assert.Single(await FolderItemsAsync(c.Admin, c, day)).ItemId);
        var entry = Assert.Single(await HistoryAsync(c.Admin, c), h => h.Kind == OrganizationKinds.FolderMoved);
        Assert.Equal(("Colleague Cal", coding.Id, "ECU coding", "Archive/ECU coding"), (entry.ActorName, entry.SubjectId, string.Join("/", entry.From), string.Join("/", entry.To)));

        Assert.Equal(HttpStatusCode.NoContent, (await MoveFolderAsync(c.Engineer, c, coding, null)).StatusCode);
        Assert.Null((await CurrentAsync(c.Admin, c, coding)).ParentId);
    }

    [Fact]
    public async Task Illegal_folder_targets_cycles_and_same_name_conflicts_are_refused_and_change_nothing()
    {
        var c = await SetupAsync();
        var top = await FolderAsync(c.Admin, c, "top");
        var child = await FolderAsync(c.Admin, c, "child", top.Id);
        var grand = await FolderAsync(c.Admin, c, "grand", child.Id);
        var other = await FolderAsync(c.Admin, c, "other");
        await FolderAsync(c.Admin, c, "CHILD", other.Id);
        var before = await FoldersAsync(c.Admin, c);

        var intoSelf = await MoveFolderAsync(c.Engineer, c, top, top.Id);
        var intoDescendant = await MoveFolderAsync(c.Engineer, c, top, grand.Id);
        var sameName = await MoveFolderAsync(c.Engineer, c, child, other.Id);
        var already = await MoveFolderAsync(c.Engineer, c, child, top.Id);
        var missing = await MoveFolderAsync(c.Engineer, c, child, Guid.NewGuid().ToString("D"));
        var stale = await c.Engineer.Browser.PostAsync($"/api/projects/{c.ProjectId}/resource-folders/{child.Id}/move", new { opId = Op(), parentId = (string?)null, baseVersion = 99 });
        await c.Admin.Browser.PatchAsync($"/api/projects/{c.ProjectId}/resource-folders/{other.Id}", new { opId = Op(), archived = true, baseVersion = other.Version });
        var intoArchived = await MoveFolderAsync(c.Engineer, c, grand, other.Id);

        Assert.Equal(ErrorCodes.InvalidTarget, await CodeAsync(intoSelf));
        Assert.Equal(ErrorCodes.InvalidTarget, await CodeAsync(intoDescendant));
        Assert.Equal(ErrorCodes.NameConflict, await CodeAsync(sameName));
        Assert.Equal(ErrorCodes.InvalidTarget, await CodeAsync(already));
        Assert.Equal(HttpStatusCode.NotFound, missing.StatusCode);
        Assert.Equal(ErrorCodes.VersionConflict, await CodeAsync(stale));
        Assert.Equal(ErrorCodes.Archived, await CodeAsync(intoArchived));
        Assert.DoesNotContain(await HistoryAsync(c.Admin, c), h => h.Kind == OrganizationKinds.FolderMoved);
        Assert.Equal(before.Select(f => (f.Id, f.ParentId, f.Name)).Order().ToArray(), (await FoldersAsync(c.Admin, c)).Select(f => (f.Id, f.ParentId, f.Name)).Order().ToArray());
    }

    [Fact]
    public async Task A_rename_that_collides_with_a_sibling_or_touches_an_archived_folder_is_refused()
    {
        var c = await SetupAsync();
        var a = await FolderAsync(c.Admin, c, "a");
        var b = await FolderAsync(c.Admin, c, "b");

        var clash = await Rename(c.Engineer, c, b, "A");
        await c.Admin.Browser.PatchAsync($"/api/projects/{c.ProjectId}/resource-folders/{a.Id}", new { opId = Op(), archived = true, baseVersion = a.Version });
        var archived = await Rename(c.Engineer, c, await CurrentAsync(c.Admin, c, a), "z");

        Assert.Equal(ErrorCodes.NameConflict, await CodeAsync(clash));
        Assert.Equal(ErrorCodes.Archived, await CodeAsync(archived));
        Assert.DoesNotContain(await HistoryAsync(c.Admin, c), h => h.Kind == OrganizationKinds.FolderRenamed);
    }

    [Fact]
    public async Task Moving_a_material_keeps_its_bytes_item_identity_and_downloads_and_history_keeps_the_earlier_upload_event()
    {
        var c = await SetupAsync();
        var from = await FolderAsync(c.Admin, c, "inbox");
        var to = await FolderAsync(c.Admin, c, "教程 images", from.Id);
        var data = Bytes(220_000, 9);
        var itemId = await UploadAsync(c.Engineer, c, from.Id, false, "guide.pdf", data);
        var folderItem = await c.Engineer.Browser.PostAsync("/api/uploads", new { projectId = c.ProjectId, folderId = from.Id, name = "raw", kind = "directory" });
        var rawId = (await folderItem.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("itemId").GetString()!;
        var inner = Bytes(4_000, 3);
        (await c.Engineer.Browser.PutContentAsync($"/api/uploads/{rawId}/files?path=day%201%2Fa.blf", new ByteArrayContent(inner))).EnsureSuccessStatusCode();
        (await c.Engineer.Browser.PostAsync($"/api/uploads/{rawId}/complete", new { entries = new[] { new { path = "day 1/a.blf", kind = "file", size = inner.Length } } })).EnsureSuccessStatusCode();

        Assert.Equal(HttpStatusCode.NoContent, (await MoveMaterial(c.Colleague, c, itemId, to.Id)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await MoveMaterial(c.Colleague, c, rawId, to.Id)).StatusCode);

        Assert.Empty(await FolderItemsAsync(c.Admin, c, from));
        Assert.Equal([itemId, rawId], (await FolderItemsAsync(c.Admin, c, to)).Select(i => i.ItemId).ToArray());
        Assert.Equal(data, await DownloadAsync(c.Admin, c, itemId));
        Assert.Equal(inner, await (await c.Admin.Browser.GetAsync($"/api/projects/{c.ProjectId}/uploads/{rawId}/download?path=" + Uri.EscapeDataString("day 1/a.blf"))).Content.ReadAsByteArrayAsync());
        Assert.Equal(data, await File.ReadAllBytesAsync(OriginalPath(from, itemId, "guide.pdf")));
        var check = await (await c.Admin.Browser.GetAsync($"/api/projects/{c.ProjectId}/maintenance/consistency")).Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(0, check.GetProperty("issues").GetArrayLength());

        var history = await HistoryAsync(c.Admin, c);
        var moved = Assert.Single(history, h => h.Kind == OrganizationKinds.MaterialMoved && h.SubjectId == itemId);
        Assert.Equal(("Colleague Cal", "guide.pdf", "inbox", "inbox/教程 images"), (moved.ActorName, moved.SubjectName, string.Join("/", moved.From), string.Join("/", moved.To)));
        var added = Assert.Single(history, h => h.Kind == OrganizationKinds.MaterialAdded && h.SubjectId == itemId);
        Assert.Equal(("Engineer Eve", "inbox"), (added.ActorName, string.Join("/", added.To)));
        Assert.True(added.Seq < moved.Seq);

        var again = await UploadAsync(c.Engineer, c, from.Id, false, "guide.pdf", Bytes(10, 1));
        Assert.Equal(HttpStatusCode.Conflict, (await MoveMaterial(c.Engineer, c, again, to.Id)).StatusCode);
        Assert.Equal(data, await DownloadAsync(c.Admin, c, itemId));

        var withdraw = await c.Engineer.Browser.PostAsync($"/api/projects/{c.ProjectId}/uploads/{itemId}/withdraw", new { opId = Op() });
        Assert.Equal(HttpStatusCode.OK, withdraw.StatusCode);
        Assert.Equal(ErrorCodes.Withdrawn, await CodeAsync(await MoveMaterial(c.Engineer, c, itemId, from.Id)));
    }

    [Fact]
    public async Task A_material_cannot_be_moved_to_the_same_archived_or_missing_folder_or_onto_a_same_name_file()
    {
        var c = await SetupAsync();
        var a = await FolderAsync(c.Admin, c, "a");
        var b = await FolderAsync(c.Admin, c, "b");
        var closed = await FolderAsync(c.Admin, c, "closed");
        var first = await UploadAsync(c.Engineer, c, a.Id, false, "Plan.xlsx", Bytes(100, 1));
        var theirs = Bytes(120, 2);
        var second = await UploadAsync(c.Engineer, c, b.Id, false, "plan.XLSX", theirs);
        await c.Admin.Browser.PatchAsync($"/api/projects/{c.ProjectId}/resource-folders/{closed.Id}", new { opId = Op(), archived = true, baseVersion = closed.Version });

        Assert.Equal(ErrorCodes.NameConflict, await CodeAsync(await MoveMaterial(c.Colleague, c, first, b.Id)));
        Assert.Equal(ErrorCodes.InvalidTarget, await CodeAsync(await MoveMaterial(c.Colleague, c, first, a.Id)));
        Assert.Equal(ErrorCodes.Archived, await CodeAsync(await MoveMaterial(c.Colleague, c, first, closed.Id)));
        Assert.Equal(HttpStatusCode.NotFound, (await MoveMaterial(c.Colleague, c, first, Guid.NewGuid().ToString("D"))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await MoveMaterial(c.Colleague, c, Op(), b.Id)).StatusCode);

        Assert.Equal(first, Assert.Single(await FolderItemsAsync(c.Admin, c, a)).ItemId);
        Assert.Equal(theirs, await DownloadAsync(c.Admin, c, second));
        Assert.DoesNotContain(await HistoryAsync(c.Admin, c), h => h.Kind == OrganizationKinds.MaterialMoved);
    }

    [Fact]
    public async Task Record_originals_keep_their_record_association_through_folder_organization_and_cannot_be_moved_out()
    {
        var c = await SetupAsync();
        var record = (await (await c.Engineer.Browser.PostAsync($"/api/projects/{c.ProjectId}/experiments", new { opId = Op(), fields = new { vin = "A1", name = "Cold start" } })).Content.ReadFromJsonAsync<ExperimentView>(Json))!;
        var data = Bytes(90_000, 5);
        var itemId = await UploadAsync(c.Engineer, c, record.Id, true, "run.7z", data);
        var folder = await FolderAsync(c.Admin, c, "ECU");
        var parent = await FolderAsync(c.Admin, c, "Parent");

        var refused = await MoveMaterial(c.Colleague, c, itemId, folder.Id);
        await Rename(c.Colleague, c, folder, "ECU renamed");
        await MoveFolderAsync(c.Colleague, c, await CurrentAsync(c.Admin, c, folder), parent.Id);

        Assert.Equal(ErrorCodes.RecordOriginal, await CodeAsync(refused));
        var files = (await (await c.Admin.Browser.GetAsync($"/api/projects/{c.ProjectId}/record-files?recordId={record.Id}")).Content.ReadFromJsonAsync<List<RecordOriginal>>(Json))!;
        Assert.Equal((itemId, record.Id), (Assert.Single(files).Item.ItemId, files[0].RecordId));
        Assert.Equal(data, await DownloadAsync(c.Colleague, c, itemId));
        var added = Assert.Single(await HistoryAsync(c.Admin, c), h => h.Kind == OrganizationKinds.MaterialAdded);
        Assert.Equal((record.Id, "Engineer Eve"), (added.RecordId, added.ActorName));
    }

    [Fact]
    public async Task Organization_changes_need_an_approved_computer_and_an_open_project()
    {
        var c = await SetupAsync();
        var folder = await FolderAsync(c.Admin, c, "a");
        var stranger = await Computer.StartAsync("Stranger", _share.Path);
        _computers.Add(stranger);
        await stranger.JoinAsync();

        Assert.Equal(HttpStatusCode.Forbidden, (await stranger.Browser.PostAsync($"/api/projects/{c.ProjectId}/resource-folders/{folder.Id}/move", new { opId = Op(), parentId = (string?)null, baseVersion = 1 })).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await Rename(stranger, c, folder, "x")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await stranger.Browser.GetAsync($"/api/projects/{c.ProjectId}/organization-history")).StatusCode);

        var project = (await (await c.Admin.Browser.GetAsync("/api/catalog")).Content.ReadFromJsonAsync<CatalogView>(Json))!.Projects.Single();
        await c.Admin.Browser.PatchAsync($"/api/projects/{c.ProjectId}", new { opId = Op(), archived = true, baseVersion = project.Version });
        Assert.Equal(ErrorCodes.Archived, await CodeAsync(await Rename(c.Engineer, c, folder, "x")));
        Assert.Equal(ErrorCodes.Archived, await CodeAsync(await MoveFolderAsync(c.Engineer, c, folder, null)));
    }
}
