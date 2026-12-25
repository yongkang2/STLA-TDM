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
    // original receipt, so a write whose outcome was lost can simply be retried. `takenOverBy` names the member whose
    // computer finished an unfinished publish for `actor`.
    public Task<AppendResult> AppendAsync(
        string opId, string action, string targetId, string digest, string actor,
        Action<IReadOnlyList<CommitRecord>>? validate = null,
        TimeSpan? budget = null, TimeProvider? time = null, string? takenOverBy = null,
        LogPosition? from = null, Func<string, CommitRecord?>? known = null) =>
        AppendAsync(
            opId, action, targetId, digest, actor,
            validate is null
                ? null
                : records =>
                {
                    validate(records);
                    return Task.CompletedTask;
                },
            budget, time, takenOverBy, from, known);

    public async Task<AppendResult> AppendAsync(
        string opId, string action, string targetId, string digest, string actor,
        Func<IReadOnlyList<CommitRecord>, Task>? validateAsync,
        TimeSpan? budget = null, TimeProvider? time = null, string? takenOverBy = null,
        LogPosition? from = null, Func<string, CommitRecord?>? known = null)
    {
        var wait = budget ?? InteractiveBudget;
        var ioBudget = wait + TimeSpan.FromSeconds(7);
        var clock = time ?? TimeProvider.System;
        var prepared = await SharedIo.RunAsync(
            () => AcquireAndReadTail(opId, action, targetId, digest, wait, from, known),
            ioBudget);

        if (prepared.Existing is not null)
        {
            return prepared.Existing;
        }

        await using (prepared.Stream)
        {
            if (validateAsync is not null)
            {
                await validateAsync(prepared.Records);
            }

            return await SharedIo.RunAsync(
                () => WriteAndFlush(prepared.Stream!, prepared.LastSeq, opId, action, targetId, digest, actor, takenOverBy, clock, prepared.Waited, prepared.Held, prepared.Retries, prepared.BytesRead),
                ioBudget);
        }
    }

    public Task<CommitLogContents> ReadAsync(TimeSpan? budget = null)
    {
        var wait = budget ?? InteractiveBudget;
        return SharedIo.RunAsync(() => ReadBlocking(wait, 0, 1, null), wait + TimeSpan.FromSeconds(7));
    }

    internal async Task WithWriteLockAsync(Func<Task> action)
    {
        var stream = await SharedIo.RunAsync(() =>
        {
            RequireShare();
            Directory.CreateDirectory(scopeDirectory);
            return Acquire(InteractiveBudget).Stream;
        }, InteractiveBudget + TimeSpan.FromSeconds(7));
        await using (stream)
        {
            await action();
        }
    }

    // Reads the receipts after a position a reader already holds (and, with `length`, only that many bytes), so catching up
    // costs the size of what is new, not of the whole history.
    public Task<CommitLogContents> ReadFromAsync(LogPosition from, long? length = null, TimeSpan? budget = null)
    {
        var wait = budget ?? InteractiveBudget;
        return SharedIo.RunAsync(() => ReadBlocking(wait, from.Offset, from.Seq + 1, length), wait + TimeSpan.FromSeconds(7));
    }

    private sealed record PreparedAppend(
        FileStream? Stream,
        IReadOnlyList<CommitRecord> Records,
        long LastSeq,
        Stopwatch Waited,
        Stopwatch Held,
        int Retries,
        long BytesRead,
        AppendResult? Existing);

    // With `from`, only the bytes after that position are read while holding the log: the history is covered by `known`
    // (the caller's receipt index), and `validate` sees just the receipts that arrived since. Without it the whole log is read.
    private PreparedAppend AcquireAndReadTail(
        string opId, string action, string targetId, string digest,
        TimeSpan budget, LogPosition? from, Func<string, CommitRecord?>? known)
    {
        RequireShare();
        Directory.CreateDirectory(scopeDirectory);
        var waited = Stopwatch.StartNew();
        var (stream, retries) = Acquire(budget);
        var held = Stopwatch.StartNew();
        try
        {
            long bytesRead = 0;
            CommitLogContents Read(long offset, long firstSeq)
            {
                stream.Seek(offset, SeekOrigin.Begin);
                var data = new byte[stream.Length - offset];
                stream.ReadExactly(data);
                bytesRead += data.Length;
                return CommitFormat.DecodeFrom(data, offset, firstSeq);
            }

            var position = from is { } p && p.Offset <= stream.Length ? p : default;
            var contents = Read(position.Offset, position.Seq + 1);
            if (position.Seq > 0 && contents.State == CommitLogState.Corrupt && contents.Records.Count == 0)
            {
                // The position does not match this file (it was replaced, or the offset was wrong): read it all.
                position = default;
                contents = Read(0, 1);
            }
            if (contents.State == CommitLogState.Corrupt)
            {
                throw new SharedFolderException(ErrorCodes.LogCorrupt, "The publish log is damaged; publishing to this project is paused.");
            }
            if (contents.State == CommitLogState.TornTail)
            {
                // Only the exclusive holder may do this; the cut-off record was never acknowledged.
                stream.SetLength(contents.ValidLength);
            }

            var existing = contents.Records.FirstOrDefault(r => r.OpId == opId) ?? (position.Seq > 0 ? known?.Invoke(opId) : null);
            if (existing is not null)
            {
                if (existing.Digest != digest || existing.Action != action || existing.TargetId != targetId)
                {
                    throw new CommitConflictException(ErrorCodes.NameConflict, "That operation ID was already used for different content.");
                }
                var result = new AppendResult(existing, true, Diagnostics(waited, held, retries, bytesRead));
                stream.Dispose();
                return new PreparedAppend(null, contents.Records, 0, waited, held, retries, bytesRead, result);
            }

            var lastSeq = contents.Records.Count > 0 ? contents.Records[^1].Seq : position.Seq;
            return new PreparedAppend(stream, contents.Records, lastSeq, waited, held, retries, bytesRead, null);
        }
        catch
        {
            stream.Dispose();
            throw;
        }
    }

    private static AppendResult WriteAndFlush(
        FileStream stream, long lastSeq, string opId, string action, string targetId, string digest,
        string actor, string? takenOverBy, TimeProvider time, Stopwatch waited, Stopwatch held, int retries, long bytesRead)
    {
        var record = new CommitRecord(lastSeq + 1, opId, action, targetId, digest, actor, takenOverBy, time.GetUtcNow());
        stream.Seek(0, SeekOrigin.End);
        stream.Write(CommitFormat.Encode(record));
        stream.Flush(flushToDisk: true);
        return new AppendResult(record, false, Diagnostics(waited, held, retries, bytesRead));
    }

    private CommitLogContents ReadBlocking(TimeSpan budget, long offset, long firstSeq, long? length)
    {
        RequireShare();
        if (!File.Exists(LogPath))
        {
            return new CommitLogContents([], offset == 0 ? CommitLogState.Ok : CommitLogState.Diverged, 0);
        }
        var deadline = Stopwatch.StartNew();
        while (true)
        {
            try
            {
                using var stream = new FileStream(LogPath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite);
                if (stream.Length < offset)
                {
                    return new CommitLogContents([], CommitLogState.Diverged, stream.Length);
                }
                var data = new byte[Math.Min(stream.Length - offset, length ?? long.MaxValue)];
                stream.Seek(offset, SeekOrigin.Begin);
                stream.ReadExactly(data);
                return CommitFormat.DecodeFrom(data, offset, firstSeq);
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

    private static CommitDiagnostics Diagnostics(Stopwatch waited, Stopwatch held, int retries, long bytesRead)
    {
        var duration = held.Elapsed.TotalMilliseconds;
        var sample = new CommitDiagnostics(Math.Max(0, waited.Elapsed.TotalMilliseconds - duration), duration, retries, bytesRead);
        Logging.DiagnosticBundle.Record(sample);
        return sample;
    }
}
