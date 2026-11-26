using System.Diagnostics;

namespace StlaTdm.Api.Storage.SharedFolder;

// The publish log of one scope (the workspace catalog, or one project). Appending a receipt is the single
// commit point: the writer holds the log exclusively, validates against the receipts already there, appends
// one record on the same handle, and flushes it to the file server before reporting success.
public sealed class CommitLog(string scopeDirectory, string? sharedRoot = null)
{
    public static readonly TimeSpan InteractiveBudget = TimeSpan.FromSeconds(3);

    private string LogPath => Path.Combine(scopeDirectory, "commits.log");

    // A vanished share must read as "disconnected", not as an empty log.
    private void RequireShare()
    {
        if (sharedRoot is not null && !Directory.Exists(sharedRoot))
        {
            throw new DirectoryNotFoundException("The shared folder cannot be reached.");
        }
    }

    public static string CatalogDirectory(string shared) =>
        Path.Combine(shared, SharedFolderProbe.ControlDirectoryName, "catalog");

    public static string ProjectDirectory(string shared, string projectId)
    {
        if (!Guid.TryParse(projectId, out var id))
        {
            throw new ArgumentException("A project ID must be a GUID.", nameof(projectId));
        }
        return Path.Combine(shared, SharedFolderProbe.ControlDirectoryName, "projects", id.ToString("D"));
    }

    // Appends one receipt. `validate` sees every receipt so far and throws CommitConflictException to refuse
    // (for example on a stale record version). Repeating an operation ID with the same digest returns the
    // original receipt, so a write whose outcome was lost can simply be retried. 	akenOverBy names the member whose\r\n    // computer finished an unfinished publish for ctor.
    public Task<AppendResult> AppendAsync(
        string opId, string action, string targetId, string digest, string actor,
        Action<IReadOnlyList<CommitRecord>>? validate = null,
        TimeSpan? budget = null, TimeProvider? time = null, string? takenOverBy = null)
    {
        var wait = budget ?? InteractiveBudget;
        return SharedIo.RunAsync(
            () => AppendBlocking(opId, action, targetId, digest, actor, validate, wait, time ?? TimeProvider.System, takenOverBy),
            wait + TimeSpan.FromSeconds(7));
    }

    public Task<CommitLogContents> ReadAsync(TimeSpan? budget = null)
    {
        var wait = budget ?? InteractiveBudget;
        return SharedIo.RunAsync(() => ReadBlocking(wait), wait + TimeSpan.FromSeconds(7));
    }

    private AppendResult AppendBlocking(
        string opId, string action, string targetId, string digest, string actor,
        Action<IReadOnlyList<CommitRecord>>? validate, TimeSpan budget, TimeProvider time, string? takenOverBy)
    {
        RequireShare();
        Directory.CreateDirectory(scopeDirectory);
        var waited = Stopwatch.StartNew();
        var (stream, retries) = Acquire(budget);
        var held = Stopwatch.StartNew();
        using (stream)
        {
            var data = new byte[stream.Length];
            stream.ReadExactly(data);
            var contents = CommitFormat.Decode(data);
            if (contents.State == CommitLogState.Corrupt)
            {
                throw new SharedFolderException(ErrorCodes.LogCorrupt, "The publish log is damaged; publishing to this project is paused.");
            }
            if (contents.State == CommitLogState.TornTail)
            {
                // Only the exclusive holder may do this; the cut-off record was never acknowledged.
                stream.SetLength(contents.ValidLength);
            }

            var existing = contents.Records.FirstOrDefault(r => r.OpId == opId);
            if (existing is not null)
            {
                if (existing.Digest != digest || existing.Action != action || existing.TargetId != targetId)
                {
                    throw new CommitConflictException(ErrorCodes.NameConflict, "That operation ID was already used for different content.");
                }
                return new AppendResult(existing, true, Diagnostics(waited, held, retries));
            }

            validate?.Invoke(contents.Records);

            var record = new CommitRecord(contents.Records.Count + 1, opId, action, targetId, digest, actor, takenOverBy, time.GetUtcNow());
            stream.Seek(0, SeekOrigin.End);
            stream.Write(CommitFormat.Encode(record));
            stream.Flush(flushToDisk: true);
            return new AppendResult(record, false, Diagnostics(waited, held, retries));
        }
    }

    private CommitLogContents ReadBlocking(TimeSpan budget)
    {
        RequireShare();
        if (!File.Exists(LogPath))
        {
            return new CommitLogContents([], CommitLogState.Ok, 0);
        }
        var deadline = Stopwatch.StartNew();
        while (true)
        {
            try
            {
                using var stream = new FileStream(LogPath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite);
                var data = new byte[stream.Length];
                stream.ReadExactly(data);
                return CommitFormat.Decode(data);
            }
            catch (IOException) when (IsBusy() && deadline.Elapsed < budget)
            {
                Thread.Sleep(Random.Shared.Next(15, 60));
            }
            catch (IOException) when (IsBusy())
            {
                throw new CommitLockBusyException();
            }
        }
    }

    private (FileStream Stream, int Retries) Acquire(TimeSpan budget)
    {
        var clock = Stopwatch.StartNew();
        var retries = 0;
        while (true)
        {
            try
            {
                return (new FileStream(LogPath, FileMode.OpenOrCreate, FileAccess.ReadWrite, FileShare.None), retries);
            }
            catch (IOException) when (IsBusy())
            {
                if (clock.Elapsed >= budget)
                {
                    throw new CommitLockBusyException();
                }
                retries++;
                Thread.Sleep(Random.Shared.Next(15, 60));
            }
        }
    }

    // True while the file exists but someone else holds it; a missing folder or share is not "busy".
    private bool IsBusy() => File.Exists(LogPath);

    private static CommitDiagnostics Diagnostics(Stopwatch waited, Stopwatch held, int retries) =>
        new(waited.Elapsed.TotalMilliseconds - held.Elapsed.TotalMilliseconds, held.Elapsed.TotalMilliseconds, retries);
}
