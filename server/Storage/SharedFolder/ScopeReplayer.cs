using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace StlaTdm.Api.Storage.SharedFolder;

// What a snapshot holds: the folded state of a scope after receipt `Seq`, the log position right after it, and the receipt
// index (every receipt up to `Seq`, found by operation ID). `LastRecord` and where it starts let a reader check the snapshot
// against the log it is about to continue from.
public sealed record SnapshotBody(
    int Format, long Seq, long Offset, long LastRecordOffset, CommitRecord LastRecord, List<CommitRecord> Receipts, JsonElement State, DateTimeOffset CreatedAt);

// Read-only snapshots under the scope's format-specific directory. A file is a digest line followed by the JSON body; it is written
// completely under a temporary name and then moved into place without overwriting, so readers never see half a snapshot and
// an existing snapshot of the same version is kept.
public static class SnapshotStore
{
    public const int Format = 1;
    public const int DefaultInterval = 1000;

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public static string Directory(string scopeDirectory, int format = Format) =>
        Path.Combine(scopeDirectory, format == Format ? "snapshots" : $"snapshots-v{format}");

    public static void Write(string scopeDirectory, SnapshotBody body)
    {
        var directory = Directory(scopeDirectory, body.Format);
        System.IO.Directory.CreateDirectory(directory);
        var path = Path.Combine(directory, $"{body.Seq:D12}.snap");
        if (File.Exists(path)) return;
        var json = JsonSerializer.Serialize(body, Json);
        var temp = path + "." + Guid.NewGuid().ToString("N") + ".tmp";
        File.WriteAllText(temp, Digest(json) + "\n" + json, new UTF8Encoding(false));
        try
        {
            File.Move(temp, path, overwrite: false);
        }
        catch (IOException) when (File.Exists(path))
        {
            File.Delete(temp);
        }
    }

    // Newest first. A file that is damaged, of another format, or cut off is skipped, never trusted.
    public static IEnumerable<SnapshotBody> Candidates(string scopeDirectory, int format = Format)
    {
        var directory = Directory(scopeDirectory, format);
        if (!System.IO.Directory.Exists(directory)) yield break;
        foreach (var file in System.IO.Directory.GetFiles(directory, "*.snap").OrderByDescending(f => f, StringComparer.Ordinal))
        {
            var body = TryRead(file, format);
            if (body is not null) yield return body;
        }
    }

    private static SnapshotBody? TryRead(string file, int format)
    {
        try
        {
            var text = File.ReadAllText(file, Encoding.UTF8);
            var newline = text.IndexOf('\n');
            if (newline < 0 || text[..newline] != Digest(text[(newline + 1)..])) return null;
            var body = JsonSerializer.Deserialize<SnapshotBody>(text[(newline + 1)..], Json);
            return body is not null && body.Format == format && body.Seq == body.LastRecord.Seq ? body : null;
        }
        catch (Exception e) when (e is JsonException or IOException)
        {
            return null;
        }
    }

    private static string Digest(string json) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(json)));
}

// Folds the receipts of one scope into a state, loading only the change files it has not seen yet. It remembers how far
// into the log it has read, so catching up reads only what is new; a new reader starts from the newest valid snapshot
// instead of the first receipt, and the receipt index it keeps answers "was this operation already published?" without
// looking at the log.
public sealed class ScopeReplayer<TState>(
    string scopeDirectory, Func<TState> create, Action<TState, CommitRecord, JsonElement> apply, string? sharedRoot = null,
    int snapshotEvery = SnapshotStore.DefaultInterval, bool loadSnapshots = true, int snapshotFormat = SnapshotStore.Format)
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    private readonly object _gate = new();
    private readonly ChangeStore _changes = new(scopeDirectory);
    private readonly Dictionary<string, CommitRecord> _receipts = [];
    private TState _state = create();
    private long _applied;
    private long _offset;
    private long _lastRecordOffset;
    private CommitRecord? _lastRecord;
    private long _snapshotSeq;
    private int _snapshotRunning;

    public long Applied
    {
        get
        {
            lock (_gate)
            {
                return _applied;
            }
        }
    }

    // Where this reader stands in the log; a writer passes it so it reads only the bytes after it.
    public LogPosition Position
    {
        get
        {
            lock (_gate)
            {
                return new LogPosition(_offset, _applied);
            }
        }
    }

    public CommitLog Log { get; } = new(scopeDirectory, sharedRoot);
    public ChangeStore Changes => _changes;

    // The receipt of an operation this reader has already applied, if any.
    public CommitRecord? FindReceipt(string opId)
    {
        lock (_gate)
        {
            return _receipts.GetValueOrDefault(opId);
        }
    }

    // Reads the state under the same lock that protects updates.
    public T Read<T>(Func<TState, T> project)
    {
        lock (_gate)
        {
            return project(_state);
        }
    }

    // Appends a receipt, reading only the log's new tail while holding it. The receipt index covers the history.
    public Task<AppendResult> AppendAsync(
        string opId, string action, string targetId, string digest, string actor,
        Action<IReadOnlyList<CommitRecord>>? validate = null, string? takenOverBy = null) =>
        Log.AppendAsync(opId, action, targetId, digest, actor, validate, takenOverBy: takenOverBy, from: Position, known: FindReceipt);

    public Task<AppendResult> AppendAsync(
        string opId, string action, string targetId, string digest, string actor,
        Func<IReadOnlyList<CommitRecord>, Task> validateAsync, string? takenOverBy = null) =>
        Log.AppendAsync(opId, action, targetId, digest, actor, validateAsync, takenOverBy: takenOverBy, from: Position, known: FindReceipt);

    // Reads the new part of the log (shared reading) and brings the state up to date. A reader that has nothing yet starts
    // from the newest snapshot that matches the log.
    public async Task<TState> RefreshAsync()
    {
        var useSnapshots = true;
        for (var attempt = 0; ; attempt++)
        {
            if (Position.Seq == 0 && useSnapshots && loadSnapshots) await LoadSnapshotAsync();
            var from = Position;
            var contents = await Log.ReadFromAsync(from);
            var positionIsWrong = from.Seq > 0 && contents.Records.Count == 0 && contents.State is CommitLogState.Corrupt or CommitLogState.Diverged;
            if (positionIsWrong && attempt == 0)
            {
                // The file is not the one this reader was following (replaced, restored, or a wrong offset): start over without snapshots.
                Reset();
                useSnapshots = false;
                continue;
            }
            if (contents.State is CommitLogState.Corrupt or CommitLogState.Diverged)
            {
                throw new SharedFolderException(ErrorCodes.LogCorrupt, "The publish log is damaged; this scope is paused.");
            }
            return await SharedIo.RunAsync(() =>
            {
                CatchUp(contents.Records);
                lock (_gate)
                {
                    StartSnapshotIfDue();
                    return _state;
                }
            });
        }
    }

    // Brings the state up to date from receipts the caller already holds, for example while it owns the log.
    public TState CatchUp(IReadOnlyList<CommitRecord> receipts)
    {
        lock (_gate)
        {
            for (var i = 0; i < receipts.Count; i++)
            {
                var receipt = receipts[i];
                if (receipt.Seq <= _applied) continue;
                if (receipt.Seq != _applied + 1)
                {
                    throw new SharedFolderException(ErrorCodes.LogCorrupt, "A receipt is missing between two reads of the publish log.");
                }
                apply(_state, receipt, _changes.ReadVerified(receipt.OpId, receipt.Digest));
                _receipts[receipt.OpId] = receipt;
                // Receipts read from the log carry their exact offsets; for any other list the size is worked out from the record.
                (_lastRecordOffset, _offset) = receipts is CommitTail tail
                    ? (tail.Starts[i], i + 1 < tail.Count ? tail.Starts[i + 1] : tail.End)
                    : (_offset, _offset + CommitFormat.EncodedLength(receipt));
                _lastRecord = receipt;
                _applied = receipt.Seq;
            }
            return _state;
        }
    }

    private void Reset()
    {
        lock (_gate)
        {
            _state = create();
            _receipts.Clear();
            _applied = _offset = _lastRecordOffset = _snapshotSeq = 0;
            _lastRecord = null;
        }
    }

    private async Task LoadSnapshotAsync()
    {
        var candidates = await SharedIo.RunAsync(() => SnapshotStore.Candidates(scopeDirectory, snapshotFormat).Take(3).ToList());
        foreach (var snapshot in candidates)
        {
            // The snapshot must continue this very log: the receipt it ends with has to be there, byte for byte.
            var check = await Log.ReadFromAsync(new LogPosition(snapshot.LastRecordOffset, snapshot.Seq - 1), snapshot.Offset - snapshot.LastRecordOffset);
            if (check.State != CommitLogState.Ok || check.Records.Count != 1 || check.Records[0] != snapshot.LastRecord || check.ValidLength != snapshot.Offset) continue;

            TState? state;
            try
            {
                state = snapshot.State.Deserialize<TState>(Json);
            }
            catch (JsonException)
            {
                continue;
            }
            if (state is null) continue;
            lock (_gate)
            {
                if (_applied != 0) return;
                _state = state;
                _receipts.Clear();
                foreach (var receipt in snapshot.Receipts) _receipts[receipt.OpId] = receipt;
                _applied = snapshot.Seq;
                _offset = snapshot.Offset;
                _lastRecordOffset = snapshot.LastRecordOffset;
                _lastRecord = snapshot.LastRecord;
                _snapshotSeq = snapshot.Seq;
            }
            return;
        }
    }

    // About every `snapshotEvery` receipts a snapshot is written, outside the log lock and off the caller's path.
    private void StartSnapshotIfDue()
    {
        if (snapshotEvery <= 0 || _lastRecord is null || _applied - _snapshotSeq < snapshotEvery) return;
        if (Interlocked.Exchange(ref _snapshotRunning, 1) == 1) return;
        SnapshotBody body;
        try
        {
            body = new SnapshotBody(
                snapshotFormat, _applied, _offset, _lastRecordOffset, _lastRecord, _receipts.Values.OrderBy(r => r.Seq).ToList(),
                JsonSerializer.SerializeToElement(_state, Json), DateTimeOffset.UtcNow);
        }
        catch (Exception e) when (e is JsonException or NotSupportedException or InvalidOperationException)
        {
            // A snapshot is an optimization; a state that cannot be written is tried again after another interval.
            _snapshotSeq = _applied;
            Interlocked.Exchange(ref _snapshotRunning, 0);
            return;
        }
        _ = Task.Run(() =>
        {
            try
            {
                SnapshotStore.Write(scopeDirectory, body);
                lock (_gate)
                {
                    _snapshotSeq = Math.Max(_snapshotSeq, body.Seq);
                }
            }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException)
            {
                // The shared drive may be away; the next catch-up tries again.
            }
            finally
            {
                Interlocked.Exchange(ref _snapshotRunning, 0);
            }
        });
    }
}
