using System.IO.Compression;
using System.Net;
using System.Net.Http.Json;
using System.Security.Cryptography;
using StlaTdm.Api.Features.Catalog;
using StlaTdm.Api.Features.Uploads;

namespace StlaTdm.Api.Tests;

public class UploadSourceTests
{
    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Reselect_after_restart_restores_empty_directories_and_publishes_once(bool legacy)
    {
        using var profile = new TempDirectory();
        using var share = new TempDirectory();
        var itemId = Guid.NewGuid().ToString("N");
        ProjectView project;
        var file = new SourceEntry("run/log.mf4", "file", 3, 123456);
        var empty = new SourceEntry("run/empty", "directory", 0);
        byte[] bytes = [7, 8, 9];
        object Start(SourceEntry[]? source) => new
        {
            projectId = project.Id, folderId = project.TestDataFolderId, itemId, name = "WLTC", kind = "directory", source
        };
        using (var first = new ApiFactory(profile))
        {
            var browser = new TestBrowser(first);
            await browser.RegisterAsync("restart-user", displayName: "Restart Rita");
            await browser.LoginAsync("restart-user");
            (await browser.PutAsync("/api/workspace", new { sharedPath = share.Path })).EnsureSuccessStatusCode();
            (await browser.PostAsync("/api/team/create")).EnsureSuccessStatusCode();
            project = (await (await browser.PostAsync("/api/projects", new { name = "Test project" })).Content.ReadFromJsonAsync<ProjectView>())!;
            (await browser.PostAsync("/api/uploads", Start(legacy ? null : [empty, file]))).EnsureSuccessStatusCode();
            if (legacy)
                (await browser.PostAsync($"/api/uploads/{itemId}/directories", new { path = empty.Path })).EnsureSuccessStatusCode();
        }

        using var second = new ApiFactory(profile);
        var again = new TestBrowser(second);
        await again.LoginAsync("restart-user");
        if (!legacy)
        {
            foreach (var changed in new[] { file with { Size = 4 }, file with { Path = "run/other" }, file with { LastModified = 42 } })
            {
                var rejected = await again.PostAsync("/api/uploads", Start([changed]));
                Assert.Equal(HttpStatusCode.Conflict, rejected.StatusCode);
                Assert.Equal(ErrorCodes.UploadSourceChanged, (await rejected.Content.ReadFromJsonAsync<ApiErrorBody>())!.Code);
            }
        }
        var resumed = await again.PostAsync("/api/uploads", Start([file]));
        resumed.EnsureSuccessStatusCode();
        var result = (await resumed.Content.ReadFromJsonAsync<UploadStart>())!;
        Assert.Equal(itemId, result.ItemId);
        Assert.Equal(empty.Path, Assert.Single(result.MissingDirectories));
        (await again.PutContentAsync($"/api/uploads/{itemId}/files?path=run/log.mf4", new ByteArrayContent(bytes))).EnsureSuccessStatusCode();
        var complete = $"/api/uploads/{itemId}/complete";
        Assert.Equal(HttpStatusCode.Conflict, (await again.PostAsync(complete, new { entries = new[] { file.Expected } })).StatusCode);
        (await again.PostAsync($"/api/uploads/{itemId}/directories", new { path = empty.Path })).EnsureSuccessStatusCode();
        var manifest = new { entries = new[] { file.Expected, empty.Expected } };
        for (var i = 0; i < 2; i++) (await again.PostAsync(complete, manifest)).EnsureSuccessStatusCode();

        var list = await again.GetAsync($"/api/projects/{project.Id}/resource-folders/{project.TestDataFolderId}/uploads");
        var published = Assert.Single((await list.Content.ReadFromJsonAsync<List<UploadItemView>>())!);
        Assert.Equal(itemId, published.ItemId);
        Assert.Equal(UploadStates.Published, published.State);
        var download = await again.GetAsync($"/api/projects/{project.Id}/uploads/{itemId}/download");
        download.EnsureSuccessStatusCode();
        using var archive = new ZipArchive(new MemoryStream(await download.Content.ReadAsByteArrayAsync()));
        Assert.Contains(archive.Entries, e => e.FullName.EndsWith("run/empty/", StringComparison.Ordinal));
        using var log = archive.Entries.Single(e => e.FullName.EndsWith("run/log.mf4", StringComparison.Ordinal)).Open();
        Assert.Equal(SHA256.HashData(bytes), SHA256.HashData(log));
    }
}
