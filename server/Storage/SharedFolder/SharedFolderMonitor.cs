namespace StlaTdm.Api.Storage.SharedFolder;

public sealed record SharedFolderStatus(
    SharedFolderState State,
    string? Detail,
    DateTimeOffset? CheckedAt,
    DateTimeOffset? LastConnectedAt);

// Checks the shared folder within a time budget. SMB calls can hang, so a check that overruns reports
// "disconnected" and its late result is ignored by generation.
public sealed class SharedFolderMonitor(Func<string, ProbeResult> probe, TimeProvider time, TimeSpan timeout)
{
    private readonly object _gate = new();
    private Task<SharedFolderStatus>? _inFlight;
    private string? _inFlightPath;
    private int _generation;
    private SharedFolderStatus _current = new(SharedFolderState.NotConfigured, null, null, null);

    public SharedFolderStatus Current
    {
        get
        {
            lock (_gate)
            {
                return _current;
            }
        }
    }

    public void Reset()
    {
        lock (_gate)
        {
            _generation++;
            _inFlight = null;
            _current = new SharedFolderStatus(SharedFolderState.NotConfigured, null, null, null);
        }
    }

    // A check already running for the same path is shared by every caller.
    public Task<SharedFolderStatus> CheckAsync(string path, CancellationToken cancellationToken = default)
    {
        lock (_gate)
        {
            if (_inFlight is { IsCompleted: false } && _inFlightPath == path)
            {
                return _inFlight;
            }
            var generation = ++_generation;
            _inFlightPath = path;
            _inFlight = RunAsync(path, generation, cancellationToken);
            return _inFlight;
        }
    }

    // Probes a candidate folder without touching the recorded status of the configured one.
    public Task<SharedFolderStatus> TestAsync(string path, CancellationToken cancellationToken = default) =>
        RunAsync(path, null, cancellationToken);

    // Makes a tested candidate the recorded status once it has been saved as the configured folder.
    public void Adopt(SharedFolderStatus status)
    {
        lock (_gate)
        {
            _generation++;
            _current = status;
        }
    }

    private async Task<SharedFolderStatus> RunAsync(string path, int? generation, CancellationToken cancellationToken)
    {
        var work = Task.Run(() => probe(path), CancellationToken.None);
        using var budgetSource = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        var budget = Task.Delay(timeout, time, budgetSource.Token);
        var finished = await Task.WhenAny(work, budget);
        await budgetSource.CancelAsync();

        ProbeResult result;
        if (finished == work)
        {
            result = await work;
        }
        else
        {
            cancellationToken.ThrowIfCancellationRequested();
            result = new ProbeResult(SharedFolderState.Disconnected, $"No answer within {timeout.TotalSeconds:0} seconds.");
        }

        lock (_gate)
        {
            var now = time.GetUtcNow();
            var status = new SharedFolderStatus(
                result.State,
                result.Detail,
                now,
                result.State is SharedFolderState.Connected or SharedFolderState.ReadOnly ? now : _current.LastConnectedAt);
            if (generation is not null && generation == _generation)
            {
                _current = status;
            }
            return status;
        }
    }
}
