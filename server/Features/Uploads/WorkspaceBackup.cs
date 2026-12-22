using System.IO.Compression;
using System.Security.Cryptography;
using System.Text;
using StlaTdm.Api.Features.Catalog;
using StlaTdm.Api.Features.Workspace;
using StlaTdm.Api.Storage;
using StlaTdm.Api.Storage.SharedFolder;

namespace StlaTdm.Api.Features.Uploads;

public sealed record BackupStatus(string? Path, DateTimeOffset? CreatedAt);

// Separate from the pre-migration SQLite backup. Never accept source or destination paths from the client.
public sealed class WorkspaceBackup(StorageContext storage, WorkspaceStore workspace, CatalogService catalog)
{
    private readonly SemaphoreSlim _gate = new(1, 1);
    private string Shared => workspace.Get()?.SharedPath
        ?? throw new SharedFolderException(ErrorCodes.SharedDisconnected, "No shared folder is configured.");

    private string DirectoryFor(string shared)
    {
        var key = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(shared)))[..16];
        return Path.Combine(storage.Paths.Backups, "workspace", key);
    }

    public BackupStatus Latest()
    {
        var directory = new DirectoryInfo(DirectoryFor(Shared));
        var last = directory.Exists ? directory.EnumerateFiles("STLA-TDM-*.zip").MaxBy(file => file.LastWriteTimeUtc) : null;
        return new(last?.FullName, last?.LastWriteTimeUtc);
    }

    public async Task<BackupStatus> CreateAsync(CancellationToken token)
    {
        if (!await _gate.WaitAsync(0, token))
            throw new UploadException(ErrorCodes.LockBusy, "A backup is already running.");
        try
        {
            var shared = Shared;
            var directory = DirectoryFor(shared);
            var relative = Path.GetRelativePath(shared, directory);
            if (!Path.IsPathRooted(relative) && !relative.StartsWith(".." + Path.DirectorySeparatorChar, StringComparison.Ordinal))
                throw new IOException("The backup location must be outside the workspace.");
            Directory.CreateDirectory(directory);
            var name = $"STLA-TDM-{DateTime.UtcNow:yyyyMMdd-HHmmss}-{Guid.NewGuid():N}";
            var final = Path.Combine(directory, name + ".zip");
            var temp = final + ".partial";
            try
            {
                var projects = await catalog.BackupDirectoriesAsync(shared);
                var files = Inventory(shared, projects, token);
                await using (var output = new FileStream(temp, FileMode.CreateNew, FileAccess.Write, FileShare.None, 81920, true))
                await using (var zip = new ZipArchive(output, ZipArchiveMode.Create))
                {
                    foreach (var (path, stamp) in files)
                    {
                        token.ThrowIfCancellationRequested();
                        var entry = zip.CreateEntry(path, CompressionLevel.Fastest);
                        if (stamp.Length < 0) continue;
                        if (stamp.Modified.Year is >= 1980 and <= 2107) entry.LastWriteTime = stamp.Modified;
                        var source = Path.Combine(shared, path);
                        RejectLink(source);
                        await using var input = new FileStream(source, FileMode.Open, FileAccess.Read, FileShare.Read, 81920, true);
                        await using var target = await entry.OpenAsync(token);
                        await input.CopyToAsync(target, token);
                    }
                }
                var after = Inventory(shared, projects, token);
                if (Shared != shared || files.Count != after.Count || files.Any(pair => !after.TryGetValue(pair.Key, out var stamp) || stamp != pair.Value))
                    throw new IOException("Workspace changed during backup.");
                token.ThrowIfCancellationRequested();
                File.Move(temp, final);
                return new(final, File.GetLastWriteTimeUtc(final));
            }
            finally
            {
                if (File.Exists(temp)) File.Delete(temp);
            }
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
            throw new UploadException(ErrorCodes.UploadIncomplete, "Could not complete the workspace backup.");
        }
        finally { _gate.Release(); }
    }

    private static void RejectLink(string path)
    {
        if (File.GetAttributes(path).HasFlag(FileAttributes.ReparsePoint))
            throw new IOException("Cannot back up a linked file or directory.");
    }

    private static Dictionary<string, (long Length, DateTime Modified)> Inventory(string shared, string[] projects, CancellationToken token)
    {
        var result = new Dictionary<string, (long, DateTime)>(StringComparer.Ordinal);
        void AddDirectory(string path)
        {
            token.ThrowIfCancellationRequested();
            RejectLink(path);
            var relative = Path.GetRelativePath(shared, path).Replace(Path.DirectorySeparatorChar, '/');
            result.Add(relative + "/", (-1, default));
            foreach (var item in new DirectoryInfo(path).EnumerateFileSystemInfos())
            {
                token.ThrowIfCancellationRequested();
                RejectLink(item.FullName);
                if (item is DirectoryInfo) AddDirectory(item.FullName);
                else if (item is FileInfo file) result.Add(relative + "/" + file.Name, (file.Length, file.LastWriteTimeUtc));
            }
        }

        AddDirectory(Path.Combine(shared, ".stla-tdm"));
        foreach (var name in projects)
        {
            if (string.IsNullOrWhiteSpace(name) || name is "." or ".." || name != Path.GetFileName(name) || Path.IsPathRooted(name))
                throw new IOException("Invalid project directory.");
            var project = Path.Combine(shared, name);
            RejectLink(project);
            AddDirectory(Path.Combine(project, "tests"));
            AddDirectory(Path.Combine(project, "resources"));
        }
        return result;
    }
}
