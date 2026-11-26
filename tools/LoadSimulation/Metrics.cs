using System.Collections.Concurrent;

namespace StlaTdm.LoadSimulation;

// Timings and outcomes of one kind of request. A request that fails or times out is counted as a failure and, for the
// "within X" figures, as a miss, exactly as PRD 7.1 asks.
public sealed class Series
{
    private readonly ConcurrentBag<double> _millis = [];
    private long _failures;

    public void Ok(TimeSpan took) => _millis.Add(took.TotalMilliseconds);

    public void Fail() => Interlocked.Increment(ref _failures);

    public long Failures => Interlocked.Read(ref _failures);
    public int Successes => _millis.Count;
    public long Total => Successes + Failures;

    public double Percentile(double fraction)
    {
        var sorted = _millis.Order().ToArray();
        return sorted.Length == 0 ? 0 : sorted[Math.Min(sorted.Length - 1, (int)Math.Ceiling(fraction * sorted.Length) - 1)];
    }

    public double Max => _millis.IsEmpty ? 0 : _millis.Max();

    // Share of all attempts (failures included) that succeeded within the limit.
    public double ShareWithin(TimeSpan limit) => Total == 0 ? 1 : _millis.Count(m => m <= limit.TotalMilliseconds) / (double)Total;
}

public sealed class Metrics
{
    private readonly ConcurrentDictionary<string, Series> _series = new();

    public Series Of(string kind) => _series.GetOrAdd(kind, _ => new Series());

    public IReadOnlyDictionary<string, Series> All => _series;

    public ConcurrentBag<string> Problems { get; } = [];
}
