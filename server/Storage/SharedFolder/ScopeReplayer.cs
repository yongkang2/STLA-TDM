using System.Text.Json;

namespace StlaTdm.Api.Storage.SharedFolder;

// Folds the receipts of one scope into a state, loading only the change files it has not seen yet.
public sealed class ScopeReplayer<TState>(string scopeDirectory, Func<TState> create, Action<TState, CommitRecord, JsonElement> apply, string? sharedRoot = null)
{
    private readonly object _gate = new();
    private readonly ChangeStore _changes = new(scopeDirectory);
    private TState _state = create();
    private long _applied;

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

    public CommitLog Log { get; } = new(scopeDirectory, sharedRoot);
    public ChangeStore Changes => _changes;

    // Reads the state under the same lock that protects updates.
    public T Read<T>(Func<TState, T> project)
    {
        lock (_gate)
        {
            return project(_state);
        }
    }

    // Reads the log (shared reading) and brings the state up to date.
    public async Task<TState> RefreshAsync()
    {
        var contents = await Log.ReadAsync();
        if (contents.State == CommitLogState.Corrupt)
        {
            throw new SharedFolderException(ErrorCodes.LogCorrupt, "The publish log is damaged; this scope is paused.");
        }
        return await SharedIo.RunAsync(() => CatchUp(contents.Records));
    }

    // Brings the state up to date from receipts the caller already holds, for example while it owns the log.
    public TState CatchUp(IReadOnlyList<CommitRecord> receipts)
    {
        lock (_gate)
        {
            foreach (var receipt in receipts.Where(r => r.Seq > _applied))
            {
                apply(_state, receipt, _changes.ReadVerified(receipt.OpId, receipt.Digest));
                _applied = receipt.Seq;
            }
            return _state;
        }
    }
}
