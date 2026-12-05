using System.IO.Compression;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using StlaTdm.Api.Features.Catalog;
using StlaTdm.Api.Features.Experiments;
using StlaTdm.Api.Features.Uploads;
using StlaTdm.Api.Storage;
using StlaTdm.Api.Storage.SharedFolder;

namespace StlaTdm.Api.Tests;

// Originals of a direct project record: saved first, uploaded now or later, and reached from the record and from Project files.
public class RecordOriginalsTests : IDisposable
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    private readonly TempDirectory _share = new();
    private readonly List<Computer> _computers = [];

    private sealed record Ctx(Computer Admin, Computer Engineer, Computer Colleague, string ProjectId, string RecordId);

    private static string Op() => Guid.NewGuid().ToString("N");

    private async Task<Computer> JoinAsync(string name, Computer admin)
    {
        var computer = await Computer.StartAsync(name, _share.Path);
        _computers.Add(computer);
        await computer.JoinAsync();
        await admin.ApproveAsync(Assert.Single(await admin.RequestsAsync()));
        return computer;
    }

    private async Task<Ctx> SetupAsync(string vehicle = "A1", string name = "Cold start")
    {
        var admin = await Computer.StartAsync("Admin Ada", _share.Path);
        _computers.Add(admin);
        await admin.CreateTeamAsync();
        var engineer = await JoinAsync("Engineer Eve", admin);
        var colleague = await JoinAsync("Colleague Cal", admin);
        var project = (await (await admin.Browser.PostAsync("/api/projects", new { opId = Op(), name = "STLA_m" })).Content.ReadFromJsonAsync<ProjectView>(Json))!;
        var record = await RegisterAsync(engineer, project.Id, vehicle, name);
        return new Ctx(admin, engineer, colleague, project.Id, record.Id);
    }

    private static async Task<ExperimentView> RegisterAsync(Computer by, string projectId, string vehicle, string name)
    {
        var response = await by.Browser.PostAsync($"/api/projects/{projectId}/experiments", new { opId = Op(), fields = new { vin = vehicle, name } });
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<ExperimentView>(Json))!;
    }

    private static Task<HttpResponseMessage> Put(Computer by, string itemId, byte[] data, string? path = null) =>
        by.Browser.PutContentAsync($"/api/uploads/{itemId}/files" + (path is null ? "" : "?path=" + Uri.EscapeDataString(path)), new ByteArrayContent(data));

    private static Task<HttpResponseMessage> Complete(Computer by, string itemId, params (string Path, string Kind, long Size)[] entries) =>
        by.Browser.PostAsync($"/api/uploads/{itemId}/complete", new { entries = entries.Select(e => new { path = e.Path, kind = e.Kind, size = e.Size }) });

    private static byte[] Bytes(int length, int seed)
    {
        var bytes = new byte[length];
        new Random(seed).NextBytes(bytes);
        return bytes;
    }

    private static async Task<string> BeginAsync(Computer by, Ctx c, string name, string kind, string? comment = null, string? itemId = null)
    {
        var response = await by.Browser.PostAsync("/api/uploads", new { projectId = c.ProjectId, experimentId = c.RecordId, name, kind, comment, itemId });
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("itemId").GetString()!;
    }

    private static async Task<string> UploadFileAsync(Computer by, Ctx c, string name, byte[] data, string? comment = null)
    {
        var id = await BeginAsync(by, c, name, "file", comment);
        (await Put(by, id, data)).EnsureSuccessStatusCode();
        (await Complete(by, id, ("", "file", data.Length))).EnsureSuccessStatusCode();
        return id;
    }

    private static async Task<List<UploadItemView>> RecordItemsAsync(Computer by, Ctx c) =>
        (await (await by.Browser.GetAsync($"/api/projects/{c.ProjectId}/experiments/{c.RecordId}/uploads")).Content.ReadFromJsonAsync<List<UploadItemView>>(Json))!;

    private static async Task<List<RecordOriginal>> ProjectFilesAsync(Computer by, Ctx c, string? recordId = null)
    {
        var response = await by.Browser.GetAsync($"/api/projects/{c.ProjectId}/record-files" + (recordId is null ? "" : "?recordId=" + recordId));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<List<RecordOriginal>>(Json))!;
    }

    private static async Task<int> AttachmentCountAsync(Computer by, Ctx c) =>
        Assert.Single((await (await by.Browser.GetAsync($"/api/projects/{c.ProjectId}/experiments")).Content.ReadFromJsonAsync<ExperimentList>(Json))!.Items).AttachmentCount;

    private static string Download(Ctx c, string itemId, string? path = null) =>
        $"/api/projects/{c.ProjectId}/uploads/{itemId}/download" + (path is null ? "" : "?path=" + Uri.EscapeDataString(path));

    public void Dispose()
    {
        foreach (var computer in _computers) computer.Dispose();
        _share.Dispose();
    }

    [Fact]
    public async Task Recycle_receipts_preserve_originals_and_independently_deleted_records_after_a_service_restart()
    {
        using var profile = new TempDirectory();
        string projectPath, recordPath, downloadPath, recordId, projectId;
        var content = Bytes(1024, 93);
        var deleteProject = new { opId = Op(), baseVersion = 1, recycled = true };
        var deletedRecordVersion = 0;
        using (var first = new ApiFactory(profile))
        {
            var admin = new TestBrowser(first);
            await admin.RegisterAsync("bin-admin");
            await admin.LoginAsync("bin-admin");
            (await admin.PutAsync("/api/workspace", new { sharedPath = _share.Path })).EnsureSuccessStatusCode();
            (await admin.PostAsync("/api/team/create")).EnsureSuccessStatusCode();
            var created = await admin.PostAsync("/api/projects", new { opId = Op(), name = "Recovery validation" });
            projectId = (await created.Content.ReadFromJsonAsync<ProjectView>(Json))!.Id;
            projectPath = $"/api/projects/{projectId}";
            var registered = await admin.PostAsync(projectPath + "/experiments", new { opId = Op(), fields = new { vin = "REC-1", name = "Recovery capture" } });
            recordId = (await registered.Content.ReadFromJsonAsync<ExperimentView>(Json))!.Id;
            recordPath = projectPath + "/experiments/" + recordId;
            var stage = await admin.PostAsync("/api/uploads", new { projectId, experimentId = recordId, name = "recovery.bin", kind = "file" });
            var itemId = (await stage.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("itemId").GetString();
            (await admin.PutContentAsync($"/api/uploads/{itemId}/files", new ByteArrayContent(content))).EnsureSuccessStatusCode();
            (await admin.PostAsync($"/api/uploads/{itemId}/complete", new { entries = new[] { new { path = "", kind = "file", size = content.Length } } })).EnsureSuccessStatusCode();
            downloadPath = projectPath + $"/uploads/{itemId}/download";
            var record = (await (await admin.GetAsync(recordPath)).Content.ReadFromJsonAsync<ExperimentView>(Json))!;
            var delete = new { opId = Op(), baseVersion = record.Version, recycled = true };
            deletedRecordVersion = record.Version + 1;
            Assert.Equal(HttpStatusCode.NoContent, (await admin.PostAsync(recordPath + "/recycle", delete)).StatusCode);
            Assert.Equal(HttpStatusCode.NoContent, (await admin.PostAsync(recordPath + "/recycle", delete)).StatusCode);
            Assert.Equal(HttpStatusCode.NotFound, (await admin.GetAsync(downloadPath)).StatusCode);
            Assert.Equal(HttpStatusCode.NoContent, (await admin.PostAsync(projectPath + "/recycle", deleteProject)).StatusCode);
            Assert.Equal(HttpStatusCode.NoContent, (await admin.PostAsync(recordPath + "/recycle", delete)).StatusCode);
            Assert.Equal(HttpStatusCode.NotFound, (await admin.GetAsync(projectPath + "/search?q=recovery")).StatusCode);
            Assert.Equal(HttpStatusCode.NotFound, (await admin.PostAsync(recordPath + "/recycle", new { opId = Op(), baseVersion = deletedRecordVersion, recycled = false })).StatusCode);
            var disconnected = _share.Path + "-offline";
            Directory.Move(_share.Path, disconnected);
            try
            {
                Assert.Equal(HttpStatusCode.NotFound, (await admin.GetAsync(recordPath)).StatusCode);
                Assert.Equal(HttpStatusCode.NotFound, (await admin.GetAsync(projectPath + "/experiments")).StatusCode);
            }
            finally
            {
                Directory.Move(disconnected, _share.Path);
            }
        }

        using var restarted = new ApiFactory(profile);
        var again = new TestBrowser(restarted);
        await again.LoginAsync("bin-admin");
        var bin = (await (await again.GetAsync("/api/recycle-bin")).Content.ReadFromJsonAsync<RecycleBin>(Json))!;
        Assert.Equal(projectId, Assert.Single(bin.Projects).Id);
        Assert.Equal(recordId, Assert.Single(bin.Records).Id);
        Assert.True(bin.Records[0].ProjectRecycled);
        Assert.Equal(HttpStatusCode.NoContent, (await again.PostAsync(projectPath + "/recycle", deleteProject)).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await again.PostAsync(projectPath + "/recycle", new { opId = Op(), baseVersion = 1, recycled = false })).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await again.PostAsync(projectPath + "/recycle", new { opId = Op(), baseVersion = 2, recycled = false })).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await again.GetAsync(recordPath + "/history")).StatusCode);

        var restoreRecord = new { opId = Op(), baseVersion = deletedRecordVersion, recycled = false };
        Assert.Equal(HttpStatusCode.NoContent, (await again.PostAsync(recordPath + "/recycle", restoreRecord)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await again.PostAsync(recordPath + "/recycle", restoreRecord)).StatusCode);
        var history = (await (await again.GetAsync(recordPath + "/history")).Content.ReadFromJsonAsync<List<ExperimentHistoryEntry>>(Json))!;
        Assert.Equal([HistoryKinds.Registered, HistoryKinds.Uploaded], history.Select(entry => entry.Kind));
        Assert.Equal(content, await (await again.GetAsync(downloadPath)).Content.ReadAsByteArrayAsync());
        var published = (await new CommitLog(CommitLog.ProjectDirectory(_share.Path, projectId)).ReadAsync()).Records;
        Assert.Single(published, record => record.Action == ExperimentActions.Recycle);
        Assert.Single(published, record => record.Action == ExperimentActions.Restore);
    }

    [Fact]
    public async Task Test_data_folder_is_idempotent_renameable_and_protects_unplaced_originals_without_moving_bytes()
    {
        var c = await SetupAsync();
        var url = $"/api/projects/{c.ProjectId}/test-data-folder";
        var responses = await Task.WhenAll(c.Engineer.Browser.PostAsync(url, new { }), c.Colleague.Browser.PostAsync(url, new { }));
        foreach (var response in responses) response.EnsureSuccessStatusCode();
        var folder = (await responses[0].Content.ReadFromJsonAsync<NodeView>(Json))!;
        Assert.Equal(TestDataFolder.Id(c.ProjectId), folder.Id);
        Assert.Equal(folder.Id, (await responses[1].Content.ReadFromJsonAsync<NodeView>(Json))!.Id);
        var log = new CommitLog(CommitLog.ProjectDirectory(_share.Path, c.ProjectId));
        Assert.Single((await log.ReadAsync()).Records, r => r.OpId == TestDataFolder.OperationId(c.ProjectId));

        var data = Bytes(4096, 71);
        var itemId = await UploadFileAsync(c.Engineer, c, "raw.bin", data);
        async Task<List<UploadItemView>> Files(string id) => (await (await c.Colleague.Browser.GetAsync(
            $"/api/projects/{c.ProjectId}/resource-folders/{id}/uploads")).Content.ReadFromJsonAsync<List<UploadItemView>>(Json))!;
        Assert.Equal((itemId, c.RecordId), (Assert.Single(await Files(folder.Id)).ItemId, Assert.Single(await Files(folder.Id)).RecordId));
        (await c.Engineer.Browser.PatchAsync($"/api/projects/{c.ProjectId}/resource-folders/{folder.Id}", new { opId = Op(), name = "Captures", baseVersion = 1 })).EnsureSuccessStatusCode();
        await UploadFileAsync(c.Engineer, c, "second.bin", Bytes(3, 72));
        Assert.Equal(2, (await Files(folder.Id)).Count);
        var conflict = await c.Colleague.Browser.PostAsync("/api/uploads", new { projectId = c.ProjectId, folderId = folder.Id, name = "RAW.bin", kind = "file" });
        Assert.Equal(HttpStatusCode.Conflict, conflict.StatusCode);

        var nested = await c.Engineer.Browser.PostAsync($"/api/projects/{c.ProjectId}/resource-folders", new { opId = Op(), name = "Other" });
        var other = (await nested.Content.ReadFromJsonAsync<NodeView>(Json))!;
        var move = await c.Engineer.Browser.PostAsync($"/api/projects/{c.ProjectId}/resource-folders/{folder.Id}/move", new { opId = Op(), parentId = other.Id, baseVersion = 2 });
        var archive = await c.Admin.Browser.PatchAsync($"/api/projects/{c.ProjectId}/resource-folders/{folder.Id}", new { opId = Op(), archived = true, baseVersion = 2 });
        foreach (var refused in new[] { move, archive })
        {
            Assert.Equal(HttpStatusCode.Conflict, refused.StatusCode);
            Assert.Equal("invalid-target", (await refused.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("code").GetString());
        }
        var project = (await (await c.Colleague.Browser.GetAsync("/api/catalog")).Content.ReadFromJsonAsync<CatalogView>(Json))!.Projects.Single();
        var unchanged = project.Folders.Single(f => f.Id == folder.Id);
        Assert.Equal(("Captures", 2, false, (string?)null), (unchanged.Name, unchanged.Version, unchanged.Archived, unchanged.ParentId));
        (await c.Colleague.Browser.PostAsync($"/api/projects/{c.ProjectId}/uploads/{itemId}/move", new { opId = Op(), folderId = other.Id })).EnsureSuccessStatusCode();
        Assert.DoesNotContain(await Files(folder.Id), i => i.ItemId == itemId);
        Assert.Equal(c.RecordId, Assert.Single(await Files(other.Id)).RecordId);
        Assert.Equal(data, await (await c.Colleague.Browser.GetAsync(Download(c, itemId))).Content.ReadAsByteArrayAsync());
        Assert.Equal(2, (await RecordItemsAsync(c.Engineer, c)).Count);
    }

    [Fact]
    public async Task An_existing_project_backfills_one_folder_through_concurrent_client_opens()
    {
        var c = await SetupAsync();
        // Publish an old-style catalog entry with no project receipts, as a pre-1.0 client did.
        var op = Op();
        var projectId = Guid.ParseExact(op, "N").ToString("D");
        var directory = CommitLog.CatalogDirectory(_share.Path);
        var body = ChangeStore.Serialize(new CreatePayload(projectId, null, "Legacy", "Legacy"));
        var digest = new ChangeStore(directory).Write(op, body);
        await new CommitLog(directory).AppendAsync(op, CatalogActions.ProjectCreate, projectId, digest, "legacy-member");
        var url = $"/api/projects/{projectId}/test-data-folder";
        foreach (var response in await Task.WhenAll(c.Engineer.Browser.PostAsync(url, new { }), c.Colleague.Browser.PostAsync(url, new { }))) response.EnsureSuccessStatusCode();
        (await c.Engineer.Browser.PostAsync(url, new { })).EnsureSuccessStatusCode();
        var log = await new CommitLog(CommitLog.ProjectDirectory(_share.Path, projectId)).ReadAsync();
        Assert.Single(log.Records);
        var catalog = (await (await c.Colleague.Browser.GetAsync("/api/catalog")).Content.ReadFromJsonAsync<CatalogView>(Json))!;
        Assert.Equal(TestDataFolder.Id(projectId), Assert.Single(catalog.Projects.Single(p => p.Id == projectId).Folders).Id);
    }

    [Fact]
    public async Task Legacy_root_name_collisions_backfill_once_and_keep_user_folders_and_retry_payload()
    {
        var c = await SetupAsync();
        var op = Op();
        var projectId = Guid.ParseExact(op, "N").ToString("D");
        var directory = CommitLog.CatalogDirectory(_share.Path);
        var digest = new ChangeStore(directory).Write(op, ChangeStore.Serialize(new CreatePayload(projectId, null, "Legacy collision", "Legacy collision")));
        await new CommitLog(directory).AppendAsync(op, CatalogActions.ProjectCreate, projectId, digest, "legacy-member");
        var first = (await (await c.Engineer.Browser.PostAsync($"/api/projects/{projectId}/resource-folders", new { opId = Op(), name = "TEST DATA" })).Content.ReadFromJsonAsync<NodeView>(Json))!;
        var second = (await (await c.Engineer.Browser.PostAsync($"/api/projects/{projectId}/resource-folders", new { opId = Op(), name = "Test data (2)" })).Content.ReadFromJsonAsync<NodeView>(Json))!;
        // Renames leave physical directories in place, including both candidates returned by UniqueDirectory.
        foreach (var name in new[] { "Test data (3)", "Test data (3)~" + TestDataFolder.Id(projectId)[..8] })
        {
            var holder = (await (await c.Engineer.Browser.PostAsync($"/api/projects/{projectId}/resource-folders", new { opId = Op(), name })).Content.ReadFromJsonAsync<NodeView>(Json))!;
            (await c.Engineer.Browser.PatchAsync($"/api/projects/{projectId}/resource-folders/{holder.Id}", new { opId = Op(), name = "Renamed " + name, baseVersion = 1 })).EnsureSuccessStatusCode();
        }
        // A previous version could leave this immutable candidate before its sibling-name validation failed.
        var pending = new ChangeStore(CommitLog.ProjectDirectory(_share.Path, projectId));
        var orphan = ChangeStore.Serialize(new CreatePayload(TestDataFolder.Id(projectId), null, "Test data", "Test data~" + TestDataFolder.Id(projectId)[..8]));
        var orphanDigest = pending.Write(TestDataFolder.OperationId(projectId), orphan);
        var url = $"/api/projects/{projectId}/test-data-folder";
        foreach (var response in await Task.WhenAll(c.Engineer.Browser.PostAsync(url, new { }), c.Colleague.Browser.PostAsync(url, new { }))) response.EnsureSuccessStatusCode();
        (await c.Engineer.Browser.PostAsync(url, new { })).EnsureSuccessStatusCode();
        Assert.Equal(orphan, pending.ReadVerified(TestDataFolder.OperationId(projectId), orphanDigest).GetRawText());
        var project = (await (await c.Colleague.Browser.GetAsync("/api/catalog")).Content.ReadFromJsonAsync<CatalogView>(Json))!.Projects.Single(p => p.Id == projectId);
        Assert.Contains(first, project.Folders);
        Assert.Contains(second, project.Folders);
        var added = project.Folders.Single(f => f.Id == TestDataFolder.Id(projectId));
        Assert.Equal("Test data (4)", added.Name);
        var log = new CommitLog(CommitLog.ProjectDirectory(_share.Path, projectId));
        Assert.Single((await log.ReadAsync()).Records, r => r.Action == CatalogActions.FolderCreate && r.TargetId == TestDataFolder.Id(projectId));
    }

    [Fact]
    public async Task Archived_legacy_project_exposes_unplaced_originals_without_publishing_a_folder()
    {
        var c = await SetupAsync();
        var op = Op();
        var projectId = Guid.ParseExact(op, "N").ToString("D");
        var directory = CommitLog.CatalogDirectory(_share.Path);
        var digest = new ChangeStore(directory).Write(op, ChangeStore.Serialize(new CreatePayload(projectId, null, "Archived legacy", "Archived legacy")));
        await new CommitLog(directory).AppendAsync(op, CatalogActions.ProjectCreate, projectId, digest, "legacy-member");
        var record = await RegisterAsync(c.Engineer, projectId, "A2", "Legacy capture");
        var legacy = c with { ProjectId = projectId, RecordId = record.Id };
        var bytes = Bytes(20, 73);
        var upload = await UploadFileAsync(c.Engineer, legacy, "legacy.bin", bytes);
        (await c.Admin.Browser.PatchAsync($"/api/projects/{projectId}", new { opId = Op(), archived = true, baseVersion = 1 })).EnsureSuccessStatusCode();
        var log = new CommitLog(CommitLog.ProjectDirectory(_share.Path, projectId));
        var before = (await log.ReadAsync()).Records.Count;
        var view = (await (await c.Colleague.Browser.GetAsync("/api/catalog")).Content.ReadFromJsonAsync<CatalogView>(Json))!.Projects.Single(p => p.Id == projectId);
        var folder = Assert.Single(view.Folders);
        Assert.Equal(TestDataFolder.Id(projectId), folder.Id);
        var listed = await c.Colleague.Browser.GetAsync($"/api/projects/{projectId}/resource-folders/{folder.Id}/uploads");
        Assert.Equal(upload, Assert.Single((await listed.Content.ReadFromJsonAsync<List<UploadItemView>>(Json))!).ItemId);
        Assert.Equal(bytes, await (await c.Colleague.Browser.GetAsync(Download(legacy, upload))).Content.ReadAsByteArrayAsync());
        Assert.Equal(HttpStatusCode.Conflict, (await c.Engineer.Browser.PostAsync($"/api/projects/{projectId}/test-data-folder", new { })).StatusCode);
        Assert.Equal(before, (await log.ReadAsync()).Records.Count);
        Assert.DoesNotContain((await log.ReadAsync()).Records, r => r.Action == CatalogActions.FolderCreate);
    }

    [Fact]
    public async Task A_record_saved_without_files_receives_an_archive_and_a_folder_later_and_both_routes_show_one_association()
    {
        var c = await SetupAsync();
        Assert.Empty(await RecordItemsAsync(c.Colleague, c));
        Assert.Empty(await ProjectFilesAsync(c.Colleague, c));
        Assert.Equal(0, await AttachmentCountAsync(c.Colleague, c));

        var archive = Bytes(200_000, 1);
        var archiveId = await UploadFileAsync(c.Engineer, c, "run 1.7z", archive, "first capture");
        var folderId = await BeginAsync(c.Engineer, c, "raw data", "directory");
        var blf = Bytes(3_000, 2);
        (await Put(c.Engineer, folderId, blf, "day 1/捕获.blf")).EnsureSuccessStatusCode();
        (await c.Engineer.Browser.PostAsync($"/api/uploads/{folderId}/directories", new { path = "empty folder" })).EnsureSuccessStatusCode();
        (await Complete(c.Engineer, folderId, ("day 1/捕获.blf", "file", blf.Length), ("empty folder", "directory", 0))).EnsureSuccessStatusCode();

        var viaRecord = await RecordItemsAsync(c.Colleague, c);
        Assert.Equal([archiveId, folderId], viaRecord.Select(i => i.ItemId).ToArray());
        Assert.All(viaRecord, i => Assert.Equal("Engineer Eve", i.UploadedByName));
        Assert.Equal("first capture", viaRecord[0].Comment);
        Assert.Equal(2, await AttachmentCountAsync(c.Colleague, c));

        var viaProjectFiles = await ProjectFilesAsync(c.Colleague, c);
        Assert.Equal([archiveId, folderId], viaProjectFiles.Select(f => f.Item.ItemId).ToArray());
        Assert.All(viaProjectFiles, f => Assert.Equal((c.RecordId, "A1", "Cold start"), (f.RecordId, f.Vin, f.TestName)));
        Assert.Equal(viaRecord.Select(i => (i.ItemId, i.RootName, i.ByteSize, i.EntryCount, i.UploadedAt)),
            viaProjectFiles.Select(f => (f.Item.ItemId, f.Item.RootName, f.Item.ByteSize, f.Item.EntryCount, f.Item.UploadedAt)));
        Assert.Equal(2, (await ProjectFilesAsync(c.Colleague, c, c.RecordId)).Count);

        Assert.Equal(archive, await (await c.Colleague.Browser.GetAsync(Download(c, archiveId))).Content.ReadAsByteArrayAsync());
        using var zip = new ZipArchive(new MemoryStream(await (await c.Colleague.Browser.GetAsync(Download(c, folderId))).Content.ReadAsByteArrayAsync()));
        Assert.Equal(["raw data/day 1/捕获.blf", "raw data/empty folder/"], zip.Entries.Select(e => e.FullName).Order(StringComparer.Ordinal).ToArray());
        Assert.Equal(blf, await (await c.Colleague.Browser.GetAsync(Download(c, folderId, "day 1/捕获.blf"))).Content.ReadAsByteArrayAsync());
        Assert.Equal(2, Directory.GetDirectories(Path.Combine(_share.Path, "STLA_m", "tests", $"undated-{c.RecordId[..8]}")).Length);
        var history = (await (await c.Colleague.Browser.GetAsync($"/api/projects/{c.ProjectId}/experiments/{c.RecordId}/history")).Content.ReadFromJsonAsync<List<ExperimentHistoryEntry>>(Json))!;
        Assert.Equal(["registered", "uploaded", "uploaded"], history.Select(h => h.Kind).ToArray());
        Assert.Equal(("Engineer Eve", "run 1.7z", "first capture"), (history[1].ActorName, history[1].Changes.Single(ch => ch.Field == "fileName").After, history[1].Changes.Single(ch => ch.Field == "comment").After));
    }

    [Fact]
    public async Task A_withdrawal_leaves_both_routes_and_the_count_but_the_record_keeps_who_uploaded_and_withdrew_and_the_bytes_stay()
    {
        var c = await SetupAsync();
        var keep = Bytes(1_000, 3);
        var gone = Bytes(2_000, 4);
        var keepId = await UploadFileAsync(c.Engineer, c, "keep.zip", keep);
        var goneId = await UploadFileAsync(c.Engineer, c, "gone.zip", gone, "wrong car");

        (await c.Admin.Browser.PostAsync($"/api/projects/{c.ProjectId}/uploads/{goneId}/withdraw", new { opId = Op() })).EnsureSuccessStatusCode();

        Assert.Equal([keepId], (await ProjectFilesAsync(c.Colleague, c)).Select(f => f.Item.ItemId).ToArray());
        Assert.Equal(1, await AttachmentCountAsync(c.Colleague, c));
        var history = await RecordItemsAsync(c.Colleague, c);
        var withdrawn = history.Single(i => i.ItemId == goneId);
        Assert.True(withdrawn.Withdrawn);
        Assert.Equal(("Engineer Eve", "Admin Ada", "wrong car"), (withdrawn.UploadedByName, withdrawn.WithdrawnByName, withdrawn.Comment));
        Assert.NotNull(withdrawn.WithdrawnAt);
        Assert.Equal(HttpStatusCode.Conflict, (await c.Colleague.Browser.GetAsync(Download(c, goneId))).StatusCode);
        Assert.Equal(gone, File.ReadAllBytes(Path.Combine(_share.Path, "STLA_m", "tests", $"undated-{c.RecordId[..8]}", "upload-" + goneId, "gone.zip")));
        Assert.Equal(keep, await (await c.Colleague.Browser.GetAsync(Download(c, keepId))).Content.ReadAsByteArrayAsync());
        var events = (await (await c.Colleague.Browser.GetAsync($"/api/projects/{c.ProjectId}/experiments/{c.RecordId}/history")).Content.ReadFromJsonAsync<List<ExperimentHistoryEntry>>(Json))!;
        Assert.Equal(["registered", "uploaded", "uploaded", "withdrawn"], events.Select(h => h.Kind).ToArray());
        Assert.Equal(("Admin Ada", "gone.zip", "wrong car"), (events[^1].ActorName, events[^1].Changes.Single(ch => ch.Field == "fileName").After, events[^1].Changes.Single(ch => ch.Field == "comment").After));
    }

    [Fact]
    public async Task A_failed_item_is_retried_under_the_same_identity_and_uploader_without_touching_published_items()
    {
        var c = await SetupAsync();
        var published = await UploadFileAsync(c.Engineer, c, "done.zip", Bytes(500, 5));
        var id = await BeginAsync(c.Engineer, c, "set", "directory");
        var one = Bytes(100, 6);
        var two = Bytes(200, 7);
        (await Put(c.Engineer, id, one, "one.bin")).EnsureSuccessStatusCode();

        Assert.Equal(HttpStatusCode.Conflict, (await Complete(c.Engineer, id, ("one.bin", "file", one.Length), ("two.bin", "file", two.Length))).StatusCode);
        Assert.Equal([published], (await ProjectFilesAsync(c.Colleague, c)).Select(f => f.Item.ItemId).ToArray());
        var failed = (await RecordItemsAsync(c.Engineer, c)).Single(i => i.ItemId == id);
        Assert.Equal(("failed", ErrorCodes.UploadIncomplete), (failed.State, failed.ErrorCode));
        Assert.DoesNotContain(id, (await RecordItemsAsync(c.Colleague, c)).Select(i => i.ItemId));
        Assert.Equal(HttpStatusCode.NotFound, (await c.Colleague.Browser.PutContentAsync($"/api/uploads/{id}/files?path=two.bin", new ByteArrayContent(two))).StatusCode);

        await BeginAsync(c.Engineer, c, "set", "directory", itemId: id);
        (await Put(c.Engineer, id, two, "two.bin")).EnsureSuccessStatusCode();
        (await Complete(c.Engineer, id, ("one.bin", "file", one.Length), ("two.bin", "file", two.Length))).EnsureSuccessStatusCode();

        var items = await ProjectFilesAsync(c.Colleague, c);
        Assert.Equal([published, id], items.Select(f => f.Item.ItemId).ToArray());
        Assert.All(items, f => Assert.Equal("Engineer Eve", f.Item.UploadedByName));
        Assert.Equal(2, await AttachmentCountAsync(c.Colleague, c));
    }

    [Fact]
    public async Task Project_files_list_originals_of_every_record_and_refuse_unknown_records_and_unapproved_computers()
    {
        var c = await SetupAsync("A1", "Cold start");
        var other = await RegisterAsync(c.Colleague, c.ProjectId, "B2", "Hot soak");
        var first = await UploadFileAsync(c.Engineer, c, "a.zip", Bytes(100, 8));
        var second = await BeginAsync(c.Colleague, c with { RecordId = other.Id }, "b.zip", "file");
        (await Put(c.Colleague, second, Bytes(120, 9))).EnsureSuccessStatusCode();
        (await Complete(c.Colleague, second, ("", "file", 120))).EnsureSuccessStatusCode();

        var all = await ProjectFilesAsync(c.Engineer, c);
        Assert.Equal([(first, "A1"), (second, "B2")], all.Select(f => (f.Item.ItemId, f.Vin)).ToArray());
        Assert.Equal([second], (await ProjectFilesAsync(c.Engineer, c, other.Id)).Select(f => f.Item.ItemId).ToArray());
        Assert.Equal(HttpStatusCode.NotFound, (await c.Engineer.Browser.GetAsync($"/api/projects/{c.ProjectId}/record-files?recordId={Guid.NewGuid():N}")).StatusCode);
        (await c.Admin.RevokeAsync(c.Colleague)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Forbidden, (await c.Colleague.Browser.GetAsync($"/api/projects/{c.ProjectId}/record-files")).StatusCode);
    }
}
