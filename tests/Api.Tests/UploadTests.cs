using System.Net;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using StlaTdm.Api.Features.Catalog;
using StlaTdm.Api.Features.Experiments;
using StlaTdm.Api.Features.Sync;
using StlaTdm.Api.Features.Uploads;
using StlaTdm.Api.Storage;
using StlaTdm.Api.Storage.SharedFolder;

namespace StlaTdm.Api.Tests;

public class UploadTests : IDisposable
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    private readonly TempDirectory _share = new();
    private readonly List<Computer> _computers = [];

    private sealed record Ctx(Computer Admin, Computer Engineer, string ProjectId, string CategoryId, string ExperimentId, string ExperimentDirectory);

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
        var project = await (await admin.Browser.PostAsync("/api/projects", new { opId = Op(), name = "byd01" })).Content.ReadFromJsonAsync<ProjectView>(Json);
        var category = await (await admin.Browser.PostAsync($"/api/projects/{project!.Id}/categories", new { opId = Op(), name = "winter" })).Content.ReadFromJsonAsync<NodeView>(Json);
        var memberId = (await engineer.StatusAsync()).MemberId;
        var experiment = await (await engineer.Browser.PostAsync($"/api/projects/{project.Id}/experiments", new
        {
            opId = Op(), categoryId = category!.Id,
            fields = new { name = "Cold start", testDate = "2026-03-11", vin = "LVSHCAMB1CE054249", vehicleModel = "BYD Han", executorId = memberId },
        })).Content.ReadFromJsonAsync<ExperimentView>(Json);
        var dir = Path.Combine(_share.Path, "byd01", "tests", "winter", $"20260311-{experiment!.Id[..8]}");
        return new Ctx(admin, engineer, project.Id, category.Id, experiment.Id, dir);
    }

    private static async Task<string> BeginAsync(Computer by, Ctx c, string name, string kind, string? itemId = null)
    {
        var response = await by.Browser.PostAsync("/api/uploads", new { projectId = c.ProjectId, experimentId = c.ExperimentId, name, kind, comment = "from the car", itemId });
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("itemId").GetString()!;
    }

    private static Task<HttpResponseMessage> Put(Computer by, string itemId, byte[] data, string? path = null) =>
        by.Browser.PutContentAsync($"/api/uploads/{itemId}/files" + (path is null ? "" : "?path=" + Uri.EscapeDataString(path)), new ByteArrayContent(data));

    private static Task<HttpResponseMessage> Complete(Computer by, string itemId, params (string Path, string Kind, long Size)[] entries) =>
        by.Browser.PostAsync($"/api/uploads/{itemId}/complete", new { entries = entries.Select(e => new { path = e.Path, kind = e.Kind, size = e.Size }) });

    [Fact]
    public async Task Queue_insert_failure_rolls_back_ready_and_retry_preserves_publication()
    {
        var c = await SetupAsync();
        var id = await BeginAsync(c.Engineer, c, "trace.mf4", "file");
        var store = c.Engineer.Services.GetRequiredService<UploadStore>();
        var queue = c.Engineer.Services.GetRequiredService<OutboxStore>();
        (await Put(c.Engineer, id, [1, 2])).EnsureSuccessStatusCode();
        var operation = new OutboxOperation(id, c.Engineer.AccountId, null, c.ProjectId, UploadActions.Publish,
            id, 0, "{}", OutboxStatus.Pending, 0, null, null, DateTimeOffset.UtcNow);
        using var db = c.Engineer.Services.GetRequiredService<StorageContext>().Database.OpenConnection();
        using var fault = db.CreateCommand();
        fault.CommandText = "CREATE TRIGGER stop_enqueue BEFORE INSERT ON outbox BEGIN SELECT RAISE(ABORT, 'simulated failure'); END";
        fault.ExecuteNonQuery();
        Assert.Throws<Microsoft.Data.Sqlite.SqliteException>(() => store.QueuePublish(operation));
        Assert.Equal(UploadStates.Staging, store.Get(id)!.State);
        Assert.DoesNotContain(queue.List(), op => op.OpId == id);
        fault.CommandText = "DROP TRIGGER stop_enqueue";
        fault.ExecuteNonQuery();
        (await Complete(c.Engineer, id, ("", "file", 2))).EnsureSuccessStatusCode();
        store.SetState(id, UploadStates.Failed, ErrorCodes.UploadIncomplete);
        store.SetState(id, UploadStates.Staging);
        Assert.Equal(UploadStates.Published, store.Get(id)!.State);
        Assert.Equal(OutboxStatus.Published, Assert.Single(queue.List(), op => op.OpId == id).Status);
    }

    private static byte[] Bytes(int length, int seed = 1)
    {
        var bytes = new byte[length];
        new Random(seed).NextBytes(bytes);
        return bytes;
    }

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
    public async Task Version_notice_is_optional_and_only_reports_a_newer_package()
    {
        var c = await SetupAsync();
        const string url = "/api/workspace/release";
        Assert.Equal(HttpStatusCode.NoContent, (await c.Engineer.Browser.GetAsync(url)).StatusCode);
        var marker = Path.Combine(_share.Path, SharedFolderProbe.ControlDirectoryName, "latest-version.txt");
        File.WriteAllText(marker, "999.1.0");
        var notice = await (await c.Engineer.Browser.GetAsync(url)).Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("999.1.0", notice.GetProperty("version").GetString());
        File.WriteAllText(marker, AppInfo.Version);
        Assert.Equal(HttpStatusCode.NoContent, (await c.Engineer.Browser.GetAsync(url)).StatusCode);
    }

    [Fact]
    public async Task Batch_download_streams_selected_items_and_rechecks_withdrawal()
    {
        var c = await SetupAsync();
        var a = await BeginAsync(c.Admin, c, "a.bin", "file");
        var b = await BeginAsync(c.Admin, c, "b.bin", "file");
        foreach (var id in new[] { a, b })
        {
            (await Put(c.Admin, id, Bytes(128))).EnsureSuccessStatusCode();
            (await Complete(c.Admin, id, ("", "file", 128))).EnsureSuccessStatusCode();
        }

        var url = $"/api/projects/{c.ProjectId}/uploads/batch-download?item={a}&item={b}";
        using var response = await c.Engineer.Browser.GetAsync(url);
        response.EnsureSuccessStatusCode();
        using var zip = new System.IO.Compression.ZipArchive(await response.Content.ReadAsStreamAsync());
        Assert.Equal(new[] { "01/a.bin", "02/b.bin" }, zip.Entries.Select(e => e.FullName));
        Assert.All(zip.Entries, e => Assert.Equal(128, e.Length));

        (await c.Admin.Browser.PostAsync($"/api/projects/{c.ProjectId}/uploads/{a}/withdraw", new { opId = Op() })).EnsureSuccessStatusCode();
        var check = await (await c.Engineer.Browser.GetAsync(url + "&check=true")).Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(a, Assert.Single(check.GetProperty("unavailable").EnumerateArray()).GetString());
        Assert.Equal(HttpStatusCode.Conflict, (await c.Engineer.Browser.GetAsync(url)).StatusCode);
    }

    [Fact]
    public async Task Ledger_export_uses_the_filtered_ledger_and_writes_an_excel_workbook()
    {
        var c = await SetupAsync();
        var memberId = (await c.Engineer.StatusAsync()).MemberId;
        var rows = Enumerable.Range(1, 26).Select(row => new
        {
            row,
            fields = new { name = "=literal", testDate = "2026-03-11", vin = $"LVSHCAMB1CE{row:D6}", vehicleModel = "BYD Han", executorId = memberId },
        }).ToArray();
        (await c.Engineer.Browser.PostAsync($"/api/projects/{c.ProjectId}/experiments/import",
            new { batchId = Op(), categoryId = c.CategoryId, rows })).EnsureSuccessStatusCode();
        var url = $"/api/projects/{c.ProjectId}/experiments/export?categoryId={c.CategoryId}&q=LVSH&pageSize=1";
        using var response = await c.Engineer.Browser.GetAsync(url);
        response.EnsureSuccessStatusCode();
        using var zip = new System.IO.Compression.ZipArchive(await response.Content.ReadAsStreamAsync());
        using var sheet = zip.GetEntry("xl/worksheets/sheet1.xml")!.Open();
        var xml = System.Xml.Linq.XDocument.Load(sheet);
        var ns = xml.Root!.Name.Namespace;
        Assert.Equal(28, xml.Descendants(ns + "row").Count());
        Assert.Contains(xml.Descendants(ns + "t"), cell => cell.Value == "LVSHCAMB1CE054249");
        Assert.Contains(xml.Descendants(ns + "t"), cell => cell.Value == "=literal");
        Assert.Empty(xml.Descendants(ns + "f"));
    }

    [Fact]
    public async Task Consistency_check_requires_admin_and_reports_changed_originals()
    {
        var c = await SetupAsync();
        var data = Bytes(512);
        var id = await BeginAsync(c.Engineer, c, "check.bin", "file");
        await Put(c.Engineer, id, data);
        (await Complete(c.Engineer, id, ("", "file", data.Length))).EnsureSuccessStatusCode();
        var url = $"/api/projects/{c.ProjectId}/maintenance/consistency";
        Assert.Equal(HttpStatusCode.Forbidden, (await c.Engineer.Browser.GetAsync(url)).StatusCode);

        var clean = await (await c.Admin.Browser.GetAsync(url)).Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(1, clean.GetProperty("checkedItems").GetInt32());
        Assert.Empty(clean.GetProperty("issues").EnumerateArray());

        var path = Path.Combine(c.ExperimentDirectory, "upload-" + id, "check.bin");
        File.WriteAllBytes(path, Bytes(512, seed: 2));
        var changed = await (await c.Admin.Browser.GetAsync(url)).Content.ReadFromJsonAsync<JsonElement>();
        var issue = Assert.Single(changed.GetProperty("issues").EnumerateArray());
        Assert.Equal(id, issue.GetProperty("itemId").GetString());
        Assert.Equal(ErrorCodes.UploadIncomplete, issue.GetProperty("code").GetString());
        Assert.Equal(Bytes(512, seed: 2), File.ReadAllBytes(path));
    }

    [Fact]
    public async Task A_compressed_file_is_streamed_verified_moved_into_the_tests_folder_and_listed_for_everyone()
    {
        var c = await SetupAsync();
        var data = Bytes(300_000);
        var id = await BeginAsync(c.Engineer, c, "log.7z", "file");

        Assert.Equal(HttpStatusCode.OK, (await Put(c.Engineer, id, data)).StatusCode);
        var done = await Complete(c.Engineer, id, ("", "file", data.Length));

        Assert.Equal(HttpStatusCode.OK, done.StatusCode);
        var final = Path.Combine(c.ExperimentDirectory, "upload-" + id, "log.7z");
        Assert.Equal(data, File.ReadAllBytes(final));
        Assert.False(Directory.Exists(Path.Combine(_share.Path, ".stla-tdm", "projects", c.ProjectId, "staging", id)));
        var manifest = JsonDocument.Parse(File.ReadAllText(Path.Combine(_share.Path, ".stla-tdm", "projects", c.ProjectId, "manifests", id + ".json")));
        Assert.Equal(Convert.ToHexString(SHA256.HashData(data)), manifest.RootElement.GetProperty("entries")[0].GetProperty("sha256").GetString());

        var items = await (await c.Admin.Browser.GetAsync($"/api/projects/{c.ProjectId}/experiments/{c.ExperimentId}/uploads")).Content.ReadFromJsonAsync<List<UploadItemView>>(Json);
        var item = Assert.Single(items!);
        Assert.Equal("Engineer Eve", item.UploadedByName);
        Assert.Equal("from the car", item.Comment);
        Assert.Equal(data.Length, item.ByteSize);
        var list = await (await c.Admin.Browser.GetAsync($"/api/projects/{c.ProjectId}/experiments?categoryId={c.CategoryId}")).Content.ReadFromJsonAsync<ExperimentList>(Json);
        Assert.Equal(1, Assert.Single(list!.Items).AttachmentCount);
    }

    [Fact]
    public async Task A_folder_keeps_its_names_nested_layout_and_empty_directories()
    {
        var c = await SetupAsync();
        var id = await BeginAsync(c.Engineer, c, "raw data", "directory");
        var b = Bytes(1000, 2);
        var d = Bytes(5000, 3);
        await Put(c.Engineer, id, b, "a/b.txt");
        await Put(c.Engineer, id, d, "a/子目录/d.bin");
        await c.Engineer.Browser.PostAsync($"/api/uploads/{id}/directories", new { path = "empty folder" });

        var done = await Complete(c.Engineer, id, ("a/b.txt", "file", b.Length), ("a/子目录/d.bin", "file", d.Length), ("empty folder", "directory", 0));

        Assert.Equal(HttpStatusCode.OK, done.StatusCode);
        var root = Path.Combine(c.ExperimentDirectory, "upload-" + id, "raw data");
        Assert.Equal(b, File.ReadAllBytes(Path.Combine(root, "a", "b.txt")));
        Assert.Equal(d, File.ReadAllBytes(Path.Combine(root, "a", "子目录", "d.bin")));
        Assert.True(Directory.Exists(Path.Combine(root, "empty folder")));
        Assert.Empty(Directory.GetFileSystemEntries(Path.Combine(root, "empty folder")));
    }

    [Fact]
    public async Task A_missing_or_wrong_sized_item_fails_verification_and_a_retry_publishes_exactly_one_item()
    {
        var c = await SetupAsync();
        var id = await BeginAsync(c.Engineer, c, "set", "directory");
        var one = Bytes(100, 4);
        var two = Bytes(200, 5);
        await Put(c.Engineer, id, one, "one.bin");

        var missing = await Complete(c.Engineer, id, ("one.bin", "file", one.Length), ("two.bin", "file", two.Length));
        Assert.Equal(HttpStatusCode.Conflict, missing.StatusCode);
        Assert.Equal(ErrorCodes.UploadIncomplete, await CodeAsync(missing));
        var wrongSize = await Complete(c.Engineer, id, ("one.bin", "file", 99));
        Assert.Equal(ErrorCodes.UploadIncomplete, await CodeAsync(wrongSize));

        await Put(c.Engineer, id, two, "two.bin");
        var done = await Complete(c.Engineer, id, ("one.bin", "file", one.Length), ("two.bin", "file", two.Length));

        Assert.Equal(HttpStatusCode.OK, done.StatusCode);
        var items = await (await c.Admin.Browser.GetAsync($"/api/projects/{c.ProjectId}/experiments/{c.ExperimentId}/uploads")).Content.ReadFromJsonAsync<List<UploadItemView>>(Json);
        Assert.Single(items!);
    }

    [Theory]
    [InlineData("../escape.txt")]
    [InlineData("a/../../escape.txt")]
    [InlineData("a\\b.txt")]
    [InlineData("/absolute.txt")]
    [InlineData("CON/x.txt")]
    [InlineData("C:/x.txt")]
    [InlineData("trailing./x.txt")]
    public async Task Paths_that_could_escape_or_that_Windows_refuses_are_rejected(string path)
    {
        var c = await SetupAsync();
        var id = await BeginAsync(c.Engineer, c, "set", "directory");

        var response = await Put(c.Engineer, id, [1, 2, 3], path);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(ErrorCodes.PathInvalid, await CodeAsync(response));
    }

    [Fact]
    public async Task A_second_upload_with_the_same_name_on_the_same_test_is_refused_and_the_first_stays_intact()
    {
        var c = await SetupAsync();
        var data = Bytes(500, 6);
        var id = await BeginAsync(c.Engineer, c, "log.zip", "file");
        await Put(c.Engineer, id, data);
        await Complete(c.Engineer, id, ("", "file", data.Length));

        var again = await c.Engineer.Browser.PostAsync("/api/uploads", new { projectId = c.ProjectId, experimentId = c.ExperimentId, name = "LOG.zip", kind = "file" });

        Assert.Equal(HttpStatusCode.Conflict, again.StatusCode);
        Assert.Equal(ErrorCodes.NameConflict, await CodeAsync(again));
        Assert.Equal(data, File.ReadAllBytes(Path.Combine(c.ExperimentDirectory, "upload-" + id, "log.zip")));
    }

    [Fact]
    public async Task A_large_file_is_streamed_without_a_second_copy_on_this_computer()
    {
        var c = await SetupAsync();
        var id = await BeginAsync(c.Engineer, c, "big.zip", "file");
        var localRoot = c.Engineer.Services.GetRequiredService<StlaTdm.Api.Storage.StorageContext>().Paths.ProfileDir;
        long Size() => Directory.GetFiles(localRoot, "*", SearchOption.AllDirectories).Sum(f => new FileInfo(f).Length);
        var before = Size();
        var data = Bytes(12_000_000, 7);

        var response = await c.Engineer.Browser.PutContentAsync($"/api/uploads/{id}/files", new StreamContent(new MemoryStream(data)));
        await Complete(c.Engineer, id, ("", "file", data.Length));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(Convert.ToHexString(SHA256.HashData(data)), Convert.ToHexString(SHA256.HashData(File.ReadAllBytes(Path.Combine(c.ExperimentDirectory, "upload-" + id, "big.zip")))));
        Assert.True(Size() - before < 1_000_000, "the original must not be copied onto this computer");
    }

    [Fact]
    public async Task A_publish_interrupted_after_the_move_is_finished_once_by_the_next_run()
    {
        var c = await SetupAsync();
        var data = Bytes(2000, 8);
        var id = await BeginAsync(c.Engineer, c, "log.7z", "file");
        await Put(c.Engineer, id, data);
        var project = Path.Combine(_share.Path, ".stla-tdm", "projects", c.ProjectId);
        var final = Path.Combine(c.ExperimentDirectory, "upload-" + id);

        HttpResponseMessage done;
        using (new FileStream(Path.Combine(project, "commits.log"), FileMode.Open, FileAccess.ReadWrite, FileShare.None))
        {
            done = await Complete(c.Engineer, id, ("", "file", data.Length));
            Assert.Single(c.Engineer.Services.GetRequiredService<OutboxStore>().List(c.Engineer.AccountId, OutboxStatus.Pending));
            // Simulate a crash right after the folder was moved but before the receipt was written.
            Directory.CreateDirectory(Path.GetDirectoryName(final)!);
            Directory.Move(Path.Combine(project, "staging", id, "data"), final);
        }
        var result = await c.Engineer.Services.GetRequiredService<SyncEngine>().RunAsync();

        Assert.Equal(HttpStatusCode.OK, done.StatusCode);
        Assert.Equal(1, result.Published);
        Assert.Equal(data, File.ReadAllBytes(Path.Combine(final, "log.7z")));
        Assert.True(File.Exists(Path.Combine(project, "manifests", id + ".json")));
        var items = await (await c.Admin.Browser.GetAsync($"/api/projects/{c.ProjectId}/experiments/{c.ExperimentId}/uploads")).Content.ReadFromJsonAsync<List<UploadItemView>>(Json);
        Assert.Single(items!);
    }

    [Fact]
    public async Task Another_persons_session_and_an_unapproved_computer_cannot_use_an_upload()
    {
        var c = await SetupAsync();
        var id = await BeginAsync(c.Engineer, c, "log.7z", "file");
        var newcomer = await Computer.StartAsync("Newcomer Nia", _share.Path);
        _computers.Add(newcomer);
        await newcomer.JoinAsync();

        var stolen = await Put(c.Admin, id, [1]);
        var denied = await newcomer.Browser.PostAsync("/api/uploads", new { projectId = c.ProjectId, experimentId = c.ExperimentId, name = "x", kind = "file" });

        Assert.Equal(HttpStatusCode.NotFound, stolen.StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, denied.StatusCode);
    }

    [Fact]
    public async Task Nothing_can_be_uploaded_into_an_archived_category()
    {
        var c = await SetupAsync();
        var category = (await (await c.Admin.Browser.GetAsync("/api/catalog")).Content.ReadFromJsonAsync<CatalogView>(Json))!.Projects[0].Categories[0];
        await c.Admin.Browser.PatchAsync($"/api/projects/{c.ProjectId}/categories/{category.Id}", new { opId = Op(), archived = true, baseVersion = category.Version });

        var response = await c.Engineer.Browser.PostAsync("/api/uploads", new { projectId = c.ProjectId, experimentId = c.ExperimentId, name = "x.zip", kind = "file" });

        Assert.Equal(ErrorCodes.Archived, await CodeAsync(response));
    }

    private async Task<string> PublishFileAsync(Ctx c, string name, byte[] data)
    {
        var id = await BeginAsync(c.Engineer, c, name, "file");
        await Put(c.Engineer, id, data);
        Assert.Equal(HttpStatusCode.OK, (await Complete(c.Engineer, id, ("", "file", data.Length))).StatusCode);
        return id;
    }

    private async Task<Computer> AddMemberAsync(Ctx c, string name)
    {
        var member = await Computer.StartAsync(name, _share.Path);
        _computers.Add(member);
        await member.JoinAsync();
        await c.Admin.ApproveAsync(Assert.Single(await c.Admin.RequestsAsync()));
        return member;
    }

    private static string Item(Ctx c, string id, string tail) => $"/api/projects/{c.ProjectId}/uploads/{id}/{tail}";

    [Fact]
    public async Task Every_approved_member_downloads_the_original_and_a_folder_comes_as_a_zip_with_its_layout()
    {
        var c = await SetupAsync();
        var data = Bytes(70_000, 7);
        var fileId = await PublishFileAsync(c, "log.7z", data);
        var folderId = await BeginAsync(c.Engineer, c, "raw data", "directory");
        var b = Bytes(500, 2);
        var d = Bytes(900, 3);
        await Put(c.Engineer, folderId, b, "a/b.txt");
        await Put(c.Engineer, folderId, d, "a/子目录/d.bin");
        await c.Engineer.Browser.PostAsync($"/api/uploads/{folderId}/directories", new { path = "empty folder" });
        await Complete(c.Engineer, folderId, ("a/b.txt", "file", b.Length), ("a/子目录/d.bin", "file", d.Length), ("empty folder", "directory", 0));

        var file = await c.Admin.Browser.GetAsync(Item(c, fileId, "download"));
        var one = await c.Admin.Browser.GetAsync(Item(c, folderId, "download") + "?path=" + Uri.EscapeDataString("a/子目录/d.bin"));
        var zip = await c.Admin.Browser.GetAsync(Item(c, folderId, "download"));
        var entries = await (await c.Admin.Browser.GetAsync(Item(c, folderId, "entries"))).Content.ReadFromJsonAsync<List<ManifestEntry>>(Json);

        Assert.Equal(data, await file.Content.ReadAsByteArrayAsync());
        Assert.Equal("log.7z", file.Content.Headers.ContentDisposition!.FileName);
        Assert.Equal(d, await one.Content.ReadAsByteArrayAsync());
        Assert.Equal(3, entries!.Count);
        using var archive = new System.IO.Compression.ZipArchive(new MemoryStream(await zip.Content.ReadAsByteArrayAsync()));
        Assert.Equal(["raw data/a/b.txt", "raw data/a/子目录/d.bin", "raw data/empty folder/"], archive.Entries.Select(e => e.FullName).Order(StringComparer.Ordinal).ToArray());
        using var inner = archive.GetEntry("raw data/a/子目录/d.bin")!.Open();
        var copy = new MemoryStream();
        await inner.CopyToAsync(copy);
        Assert.Equal(d, copy.ToArray());
    }

    [Theory]
    [InlineData("../log.7z")]
    [InlineData("missing.bin")]
    [InlineData("a/../b.txt")]
    public async Task Only_files_listed_in_the_manifest_can_be_downloaded(string path)
    {
        var c = await SetupAsync();
        var id = await BeginAsync(c.Engineer, c, "set", "directory");
        var one = Bytes(100, 4);
        await Put(c.Engineer, id, one, "a/b.txt");
        await Complete(c.Engineer, id, ("a/b.txt", "file", one.Length));

        var response = await c.Admin.Browser.GetAsync(Item(c, id, "download") + "?path=" + Uri.EscapeDataString(path));

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task The_uploader_or_an_administrator_withdraws_but_another_member_cannot_and_the_original_stays()
    {
        var c = await SetupAsync();
        var data = Bytes(2_000, 5);
        var mine = await PublishFileAsync(c, "mine.zip", data);
        var other = await AddMemberAsync(c, "Member Max");

        var refused = await other.Browser.PostAsync(Item(c, mine, "withdraw"), new { opId = Op() });
        Assert.Equal(HttpStatusCode.Forbidden, refused.StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await other.Browser.GetAsync(Item(c, mine, "download"))).StatusCode);

        var withdrawn = await c.Engineer.Browser.PostAsync(Item(c, mine, "withdraw"), new { opId = Op() });
        Assert.Equal(HttpStatusCode.OK, withdrawn.StatusCode);
        var view = await withdrawn.Content.ReadFromJsonAsync<UploadItemView>(Json);
        Assert.True(view!.Withdrawn);
        Assert.Equal("Engineer Eve", view.WithdrawnByName);

        foreach (var who in new[] { other, c.Admin, c.Engineer })
        {
            var denied = await who.Browser.GetAsync(Item(c, mine, "download"));
            Assert.Equal(HttpStatusCode.Conflict, denied.StatusCode);
            Assert.Equal(ErrorCodes.Withdrawn, await CodeAsync(denied));
        }
        Assert.Equal(data, File.ReadAllBytes(Path.Combine(c.ExperimentDirectory, "upload-" + mine, "mine.zip")));
        var list = await (await c.Admin.Browser.GetAsync($"/api/projects/{c.ProjectId}/experiments?categoryId={c.CategoryId}")).Content.ReadFromJsonAsync<ExperimentList>(Json);
        Assert.Equal(0, Assert.Single(list!.Items).AttachmentCount);

        var items = await (await c.Admin.Browser.GetAsync($"/api/projects/{c.ProjectId}/experiments/{c.ExperimentId}/uploads")).Content.ReadFromJsonAsync<List<UploadItemView>>(Json);
        var kept = Assert.Single(items!);
        Assert.True(kept.Withdrawn);
        Assert.Equal("Engineer Eve", kept.UploadedByName);
        Assert.NotNull(kept.WithdrawnAt);
    }

    [Fact]
    public async Task An_administrator_can_withdraw_for_someone_else_and_the_name_becomes_free_again()
    {
        var c = await SetupAsync();
        var id = await PublishFileAsync(c, "wrong.zip", Bytes(300, 6));

        var withdrawn = await c.Admin.Browser.PostAsync(Item(c, id, "withdraw"), new { opId = Op() });
        var again = await c.Admin.Browser.PostAsync(Item(c, id, "withdraw"), new { opId = Op() });
        var corrected = await PublishFileAsync(c, "wrong.zip", Bytes(310, 8));

        Assert.True((await withdrawn.Content.ReadFromJsonAsync<UploadItemView>(Json))!.Withdrawn);
        Assert.Equal(HttpStatusCode.OK, again.StatusCode);
        var items = await (await c.Admin.Browser.GetAsync($"/api/projects/{c.ProjectId}/experiments/{c.ExperimentId}/uploads")).Content.ReadFromJsonAsync<List<UploadItemView>>(Json);
        Assert.Equal(2, items!.Count);
        Assert.Single(items!, i => !i.Withdrawn && i.ItemId == corrected);
    }

    // The upload is verified and queued, then the "computer" stops right after the folder moved and the intent was written.
    private async Task<(string Id, string Project, string Final)> LeaveUnfinishedAsync(Ctx c, string name, byte[] data)
    {
        var id = await BeginAsync(c.Engineer, c, name, "file");
        await Put(c.Engineer, id, data);
        var project = Path.Combine(_share.Path, ".stla-tdm", "projects", c.ProjectId);
        using (new FileStream(Path.Combine(project, "commits.log"), FileMode.Open, FileAccess.ReadWrite, FileShare.None))
        {
            Assert.Equal(HttpStatusCode.OK, (await Complete(c.Engineer, id, ("", "file", data.Length))).StatusCode);
        }
        var op = c.Engineer.Services.GetRequiredService<OutboxStore>().List(c.Engineer.AccountId, OutboxStatus.Pending).Single();
        var final = Path.Combine(c.ExperimentDirectory, "upload-" + id);
        UploadPublishHandler.Promote(
            JsonSerializer.Deserialize<PublishUpload>(op.Payload, Json)!, new PendingPublish(op.OpId, op.Scope, op.TargetId, op.MemberId!, c.Engineer.Services.GetRequiredService<StorageContext>().DeviceId, op.AccountId, op.Payload),
            _share.Path, project, Path.Combine(project, "staging", id), final);
        return (id, project, final);
    }

    private static async Task<TakeoverReport> TakeOverAsync(Computer by, Ctx c)
    {
        var response = await by.Browser.PostAsync($"/api/projects/{c.ProjectId}/takeover");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<TakeoverReport>(Json))!;
    }

    [Fact]
    public async Task A_regular_member_finishes_a_publish_left_after_the_move_and_the_receipt_is_written_exactly_once()
    {
        var c = await SetupAsync();
        var data = Bytes(3_000, 9);
        var (id, project, final) = await LeaveUnfinishedAsync(c, "log.7z", data);
        var other = await AddMemberAsync(c, "Member Max");

        var report = await TakeOverAsync(other, c);

        Assert.Equal(1, report.Completed);
        var items = await (await c.Admin.Browser.GetAsync($"/api/projects/{c.ProjectId}/experiments/{c.ExperimentId}/uploads")).Content.ReadFromJsonAsync<List<UploadItemView>>(Json);
        Assert.Equal("Engineer Eve", Assert.Single(items!).UploadedByName);
        var receipt = Assert.Single((await new CommitLog(project).ReadAsync()).Records, r => r.OpId == id);
        Assert.Equal((await c.Engineer.StatusAsync()).MemberId, receipt.Actor);
        Assert.Equal((await other.StatusAsync()).MemberId, receipt.TakenOverBy);
        Assert.Equal(data, File.ReadAllBytes(Path.Combine(final, "log.7z")));
        Assert.False(File.Exists(Path.Combine(project, "intents", id + ".json")));
        Assert.False(Directory.Exists(Path.Combine(project, "staging", id)));

        // The original computer comes back: its queued operation finds the receipt and does not write a second one.
        var result = await c.Engineer.Services.GetRequiredService<SyncEngine>().RunAsync();
        Assert.Equal(1, result.Published);
        Assert.Single((await new CommitLog(project).ReadAsync()).Records, r => r.OpId == id);
        Assert.Equal(0, (await TakeOverAsync(c.Admin, c)).Completed);
    }

    [Fact]
    public async Task A_publish_whose_initiator_lost_approval_is_kept_and_listed_for_an_administrator()
    {
        var c = await SetupAsync();
        var data = Bytes(1_500, 10);
        var (id, project, final) = await LeaveUnfinishedAsync(c, "log.7z", data);
        Assert.Equal(HttpStatusCode.NoContent, (await c.Admin.RevokeAsync(c.Engineer)).StatusCode);

        var report = await TakeOverAsync(c.Admin, c);

        Assert.Equal(1, report.NeedsAttention);
        Assert.Equal(0, report.Completed);
        Assert.Equal(data, File.ReadAllBytes(Path.Combine(final, "log.7z")));
        Assert.True(File.Exists(Path.Combine(project, "intents", id + ".json")));
        Assert.DoesNotContain((await new CommitLog(project).ReadAsync()).Records, r => r.OpId == id);
        var view = await (await c.Admin.Browser.GetAsync($"/api/projects/{c.ProjectId}/maintenance")).Content.ReadFromJsonAsync<MaintenanceView>(Json);
        var item = Assert.Single(view!.Attention);
        Assert.Equal(id, item.ItemId);
        Assert.Equal(ErrorCodes.DeviceNotApproved, item.Code);
    }

    [Fact]
    public async Task A_leftover_intent_whose_receipt_exists_is_closed_without_a_second_receipt()
    {
        var c = await SetupAsync();
        var id = await PublishFileAsync(c, "log.7z", Bytes(400, 11));
        var project = Path.Combine(_share.Path, ".stla-tdm", "projects", c.ProjectId);
        var staging = Path.Combine(project, "staging", id);
        Directory.CreateDirectory(Path.Combine(project, "intents"));
        Directory.CreateDirectory(staging);
        File.WriteAllText(Path.Combine(staging, "manifest.json"), "{}");
        var intent = new PublishIntent(id, c.ProjectId, id, "m", "d", "a", UploadActions.Publish, id, "{}", "staging", "final", "digest");
        File.WriteAllText(Path.Combine(project, "intents", id + ".json"), JsonSerializer.Serialize(intent, Json));
        var before = (await new CommitLog(project).ReadAsync()).Records.Count;

        var report = await TakeOverAsync(c.Admin, c);

        Assert.Equal(1, report.Closed);
        Assert.False(File.Exists(Path.Combine(project, "intents", id + ".json")));
        Assert.False(Directory.Exists(staging));
        Assert.Equal(before, (await new CommitLog(project).ReadAsync()).Records.Count);
    }

    [Fact]
    public async Task Only_an_administrator_reclaims_staging_and_only_what_is_certainly_finished_with()
    {
        var c = await SetupAsync();
        var project = Path.Combine(_share.Path, ".stla-tdm", "projects", c.ProjectId);
        var published = await PublishFileAsync(c, "done.zip", Bytes(200, 12));
        Directory.CreateDirectory(Path.Combine(project, "staging", published, "data"));
        File.WriteAllText(Path.Combine(project, "staging", published, "manifest.json"), "{}");
        var abandoned = await BeginAsync(c.Engineer, c, "dropped.zip", "file");
        await Put(c.Engineer, abandoned, Bytes(100, 13));
        var (pending, _, _) = await LeaveUnfinishedAsync(c, "waiting.zip", Bytes(100, 14));

        var denied = await c.Engineer.Browser.PostAsync($"/api/projects/{c.ProjectId}/maintenance/cleanup", new { minAgeHours = 0 });
        var recent = await (await c.Admin.Browser.PostAsync($"/api/projects/{c.ProjectId}/maintenance/cleanup", new { })).Content.ReadFromJsonAsync<CleanupReport>(Json);
        var staged = Path.Combine(project, "staging", abandoned, "data", "dropped.zip");
        // The files were written a moment ago; with the clock moved on they are older than a zero age limit.
        ((MutableTimeProvider)c.Admin.Services.GetRequiredService<TimeProvider>()).Advance(TimeSpan.FromMinutes(5));
        CleanupReport? now;
        using (new FileStream(staged, FileMode.Open, FileAccess.Read, FileShare.None))
        {
            now = await (await c.Admin.Browser.PostAsync($"/api/projects/{c.ProjectId}/maintenance/cleanup", new { minAgeHours = 0 })).Content.ReadFromJsonAsync<CleanupReport>(Json);
        }

        Assert.Equal(HttpStatusCode.Forbidden, denied.StatusCode);
        Assert.Equal([published], recent!.Removed);
        Assert.Empty(now!.Removed);
        Assert.True(Directory.Exists(Path.Combine(project, "staging", abandoned)));

        var later = await (await c.Admin.Browser.PostAsync($"/api/projects/{c.ProjectId}/maintenance/cleanup", new { minAgeHours = 0 })).Content.ReadFromJsonAsync<CleanupReport>(Json);
        Assert.Equal([abandoned], later!.Removed);
        Assert.True(Directory.Exists(Path.Combine(project, "staging", pending)));
    }

    private static async Task<NodeView> FolderAsync(Computer by, Ctx c, string name) =>
        (await (await by.Browser.PostAsync($"/api/projects/{c.ProjectId}/resource-folders", new { opId = Op(), name })).Content.ReadFromJsonAsync<NodeView>(Json))!;

    private static async Task<string> BeginInFolderAsync(Computer by, Ctx c, string folderId, string name, string kind)
    {
        var response = await by.Browser.PostAsync("/api/uploads", new { projectId = c.ProjectId, folderId, name, kind });
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("itemId").GetString()!;
    }

    private async Task<string> PublishInFolderAsync(Computer by, Ctx c, string folderId, string name, byte[] data)
    {
        var id = await BeginInFolderAsync(by, c, folderId, name, "file");
        await Put(by, id, data);
        Assert.Equal(HttpStatusCode.OK, (await Complete(by, id, ("", "file", data.Length))).StatusCode);
        return id;
    }

    private static async Task<List<UploadItemView>> FolderItemsAsync(Computer by, Ctx c, string folderId) =>
        (await (await by.Browser.GetAsync($"/api/projects/{c.ProjectId}/resource-folders/{folderId}/uploads")).Content.ReadFromJsonAsync<List<UploadItemView>>(Json))!;

    private static async Task<List<ResourceHit>> SearchAsync(Computer by, Ctx c, string query, string? folderId = null)
    {
        var response = await by.Browser.GetAsync($"/api/projects/{c.ProjectId}/resources/search?q={Uri.EscapeDataString(query)}" + (folderId is null ? "" : "&folderId=" + folderId));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<List<ResourceHit>>(Json))!;
    }

    [Fact]
    public async Task Ordinary_materials_need_no_record_and_nested_folder_downloads_keep_contents_and_empty_directories()
    {
        var c = await SetupAsync();
        var project = (await (await c.Engineer.Browser.PostAsync("/api/projects", new { name = "项目 materials" })).Content.ReadFromJsonAsync<ProjectView>(Json))!;
        c = c with { ProjectId = project.Id };
        var root = await FolderAsync(c.Engineer, c, "教程");
        var folder = (await (await c.Engineer.Browser.PostAsync($"/api/projects/{c.ProjectId}/resource-folders", new { name = "ECU coding", parentId = root.Id })).Content.ReadFromJsonAsync<NodeView>(Json))!;
        var data = Bytes(4096, 38);
        var fileId = await PublishInFolderAsync(c.Engineer, c, folder.Id, "说明 image.png", data);
        var id = await BeginInFolderAsync(c.Engineer, c, folder.Id, "原始 data", "directory");
        (await Put(c.Engineer, id, data, "day 1/照片.png")).EnsureSuccessStatusCode();
        (await c.Engineer.Browser.PostAsync($"/api/uploads/{id}/directories", new { path = "empty 子目录" })).EnsureSuccessStatusCode();
        (await Complete(c.Engineer, id, ("day 1/照片.png", "file", data.Length), ("empty 子目录", "directory", 0))).EnsureSuccessStatusCode();
        (await Complete(c.Engineer, id, ("day 1/照片.png", "file", data.Length), ("empty 子目录", "directory", 0))).EnsureSuccessStatusCode();

        Assert.Equal(2, (await FolderItemsAsync(c.Admin, c, folder.Id)).Count);
        Assert.Equal(data, await (await c.Admin.Browser.GetAsync(Item(c, fileId, "download"))).Content.ReadAsByteArrayAsync());
        var downloaded = await c.Admin.Browser.GetAsync(Item(c, id, "download"));
        downloaded.EnsureSuccessStatusCode();
        using var zip = new System.IO.Compression.ZipArchive(new MemoryStream(await downloaded.Content.ReadAsByteArrayAsync()));
        Assert.Equal(["原始 data/day 1/照片.png", "原始 data/empty 子目录/"], zip.Entries.Select(e => e.FullName).Order(StringComparer.Ordinal).ToArray());
        using var original = zip.GetEntry("原始 data/day 1/照片.png")!.Open();
        using var copy = new MemoryStream();
        await original.CopyToAsync(copy);
        Assert.Equal(data, copy.ToArray());
        var ledger = (await (await c.Admin.Browser.GetAsync($"/api/projects/{c.ProjectId}/experiments")).Content.ReadFromJsonAsync<ExperimentList>(Json))!;
        Assert.Empty(ledger.Items);
        var pending = await BeginInFolderAsync(c.Engineer, c, folder.Id, "late.zip", "file");
        (await Put(c.Engineer, pending, data)).EnsureSuccessStatusCode();
        (await c.Admin.Browser.PatchAsync($"/api/projects/{c.ProjectId}/resource-folders/{root.Id}", new { archived = true, baseVersion = root.Version })).EnsureSuccessStatusCode();
        var blocked = await c.Engineer.Browser.PostAsync("/api/uploads", new { projectId = c.ProjectId, folderId = folder.Id, name = "blocked.zip", kind = "file" });
        Assert.Equal(ErrorCodes.Archived, await CodeAsync(blocked));
        Assert.Equal(ErrorCodes.Archived, await CodeAsync(await Complete(c.Engineer, pending, ("", "file", data.Length))));
        Assert.Equal(HttpStatusCode.OK, (await c.Admin.Browser.GetAsync(Item(c, id, "download"))).StatusCode);
        (await c.Admin.Browser.PostAsync(Item(c, id, "withdraw"), new { opId = Op() })).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Conflict, (await c.Engineer.Browser.GetAsync(Item(c, id, "download"))).StatusCode);
        (await c.Admin.RevokeAsync(c.Engineer)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Forbidden, (await c.Engineer.Browser.GetAsync(Item(c, fileId, "download"))).StatusCode);
    }

    [Fact]
    public async Task Resource_files_are_uploaded_into_folders_downloaded_in_their_original_form_and_found_by_file_name()
    {
        var c = await SetupAsync();
        var other = await AddMemberAsync(c, "Member Max");
        var manuals = await FolderAsync(c.Admin, c, "manuals");
        var wiring = await FolderAsync(c.Admin, c, "接线 图");
        var sheet = Bytes(5_000, 20);
        var pdf = Bytes(3_000, 21);
        var sheetId = await PublishInFolderAsync(c.Engineer, c, manuals.Id, "Wiring Plan.xlsx", sheet);
        await PublishInFolderAsync(c.Engineer, c, wiring.Id, "spec.pdf", pdf);
        var photos = await BeginInFolderAsync(c.Engineer, c, wiring.Id, "photos", "directory");
        var jpg = Bytes(800, 22);
        await Put(c.Engineer, photos, jpg, "day 1/IMG_0042.jpg");
        Assert.Equal(HttpStatusCode.OK, (await Complete(c.Engineer, photos, ("day 1/IMG_0042.jpg", "file", jpg.Length))).StatusCode);

        Assert.Equal(sheet, File.ReadAllBytes(Path.Combine(_share.Path, "byd01", "resources", "manuals", "upload-" + sheetId, "Wiring Plan.xlsx")));
        Assert.Equal(["Wiring Plan.xlsx"], (await FolderItemsAsync(other, c, manuals.Id)).Select(i => i.RootName).ToArray());
        Assert.Equal(["spec.pdf", "photos"], (await FolderItemsAsync(other, c, wiring.Id)).Select(i => i.RootName).ToArray());
        var download = await other.Browser.GetAsync($"/api/projects/{c.ProjectId}/uploads/{sheetId}/download");
        Assert.Equal(sheet, await download.Content.ReadAsByteArrayAsync());

        var byName = await SearchAsync(other, c, "wiring");
        var hit = Assert.Single(byName);
        Assert.Equal(("Wiring Plan.xlsx", "manuals"), (hit.Item.RootName, hit.FolderName));
        var inside = Assert.Single(await SearchAsync(other, c, "img_0042"));
        Assert.Equal(("photos", "接线 图"), (inside.Item.RootName, inside.FolderName));
        Assert.Equal(["day 1/IMG_0042.jpg"], inside.Matches);
        Assert.Empty(await SearchAsync(other, c, "img_0042", manuals.Id));
        Assert.Equal(3, (await SearchAsync(other, c, ".")).Count);
        Assert.Equal(HttpStatusCode.BadRequest, (await other.Browser.GetAsync($"/api/projects/{c.ProjectId}/resources/search?q=%20")).StatusCode);

        var withdrawn = await c.Engineer.Browser.PostAsync($"/api/projects/{c.ProjectId}/uploads/{sheetId}/withdraw", new { opId = Op() });
        Assert.Equal(HttpStatusCode.OK, withdrawn.StatusCode);
        Assert.Empty(await SearchAsync(other, c, "wiring"));
        Assert.Equal(HttpStatusCode.Conflict, (await other.Browser.GetAsync($"/api/projects/{c.ProjectId}/uploads/{sheetId}/download")).StatusCode);
    }

    [Fact]
    public async Task Only_the_uploader_or_an_administrator_withdraws_a_resource_and_the_name_is_free_per_folder()
    {
        var c = await SetupAsync();
        var other = await AddMemberAsync(c, "Member Max");
        var first = await FolderAsync(c.Admin, c, "first");
        var second = await FolderAsync(c.Admin, c, "second");
        var id = await PublishInFolderAsync(c.Engineer, c, first.Id, "notes.docx", Bytes(300, 23));

        await PublishInFolderAsync(c.Engineer, c, second.Id, "notes.docx", Bytes(310, 24));
        var twice = await c.Engineer.Browser.PostAsync("/api/uploads", new { projectId = c.ProjectId, folderId = first.Id, name = "NOTES.docx", kind = "file" });
        var refused = await other.Browser.PostAsync($"/api/projects/{c.ProjectId}/uploads/{id}/withdraw", new { opId = Op() });
        var allowed = await c.Admin.Browser.PostAsync($"/api/projects/{c.ProjectId}/uploads/{id}/withdraw", new { opId = Op() });

        Assert.Equal(ErrorCodes.NameConflict, await CodeAsync(twice));
        Assert.Equal(HttpStatusCode.Forbidden, refused.StatusCode);
        Assert.Equal(HttpStatusCode.OK, allowed.StatusCode);
        Assert.Equal(second.Id, Assert.Single(await SearchAsync(c.Admin, c, "notes")).FolderId);
    }

    [Fact]
    public async Task A_resource_upload_needs_exactly_one_open_target()
    {
        var c = await SetupAsync();
        var folder = await FolderAsync(c.Admin, c, "plans");

        var both = await c.Engineer.Browser.PostAsync("/api/uploads", new { projectId = c.ProjectId, experimentId = c.ExperimentId, folderId = folder.Id, name = "x.zip", kind = "file" });
        var neither = await c.Engineer.Browser.PostAsync("/api/uploads", new { projectId = c.ProjectId, name = "x.zip", kind = "file" });
        var unknown = await c.Engineer.Browser.PostAsync("/api/uploads", new { projectId = c.ProjectId, folderId = Guid.NewGuid().ToString("D"), name = "x.zip", kind = "file" });
        await c.Admin.Browser.PatchAsync($"/api/projects/{c.ProjectId}/resource-folders/{folder.Id}", new { opId = Op(), archived = true, baseVersion = folder.Version });
        var archived = await c.Engineer.Browser.PostAsync("/api/uploads", new { projectId = c.ProjectId, folderId = folder.Id, name = "x.zip", kind = "file" });

        Assert.Equal(HttpStatusCode.BadRequest, both.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, neither.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, unknown.StatusCode);
        Assert.Equal(ErrorCodes.Archived, await CodeAsync(archived));
    }
}