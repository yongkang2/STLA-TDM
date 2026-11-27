using System.Text;
using System.Text.Json;

namespace StlaTdm.LoadSimulation;

public sealed record CacheFacts(int Client, long BudgetBytes, long IndexBytes, bool OverBudget, long DraftBytes, long DatabaseFileBytes);

public sealed class RunFacts
{
    public DateTimeOffset Started { get; set; }
    public DateTimeOffset Finished { get; set; }
    public string Version { get; set; } = "";
    public double SeedVisibleSeconds { get; set; }
    public List<double> FirstOpenMillis { get; } = [];
    public List<CacheFacts> Caches { get; } = [];
}

public sealed record Criterion(string Name, string Requirement, string Result, bool? Passed, bool TimingOnly = false);

// The figures PRD 7.1 asks for, as a Markdown report and a JSON file, and the pass/fail verdict against its criteria.
public sealed class Report
{
    private readonly Options _options;
    private readonly RunFacts _facts;
    private readonly Metrics _metrics;
    private readonly long _bytesUploaded;
    private readonly long _smallFiles;
    private readonly long _peakUploaderGrowth;

    public Report(Options options, RunFacts facts, Metrics metrics, long bytesUploaded, long smallFiles, long peakUploaderGrowth)
    {
        _options = options;
        _facts = facts;
        _metrics = metrics;
        _bytesUploaded = bytesUploaded;
        _smallFiles = smallFiles;
        _peakUploaderGrowth = peakUploaderGrowth;
        Criteria = Evaluate();
    }

    public List<Criterion> Criteria { get; }

    public bool AllPassed => Criteria.All(c => c.Passed != false);

    public bool SmokePassed => Criteria.Where(c => !c.TimingOnly).All(c => c.Passed == true);

    private List<Criterion> Evaluate()
    {
        var list = new List<Criterion>();
        var query = _metrics.Of("query");
        if (_options.Smoke)
        {
            list.Add(new Criterion("VIN query correctness", "Queries ran and returned the requested VIN",
                $"{query.Failures} failed of {query.Total}", query.Total > 0 && query.Failures == 0));
        }
        list.Add(query.Total == 0
            ? new Criterion("VIN query", "At least 95% show correct results within 1 second", "no queries ran", null, TimingOnly: true)
            : new Criterion("VIN query", "At least 95% show correct results within 1 second",
                $"{query.ShareWithin(TimeSpan.FromSeconds(1)):P1} of {query.Total} within 1 s (p95 {query.Percentile(0.95):F0} ms)", query.ShareWithin(TimeSpan.FromSeconds(1)) >= 0.95, TimingOnly: true));

        var visibility = _metrics.Of("visibility");
        list.Add(visibility.Total == 0
            ? new Criterion("Cross-client visibility", "At least 95% visible to another computer within 60 seconds", "no registrations were saved", null, TimingOnly: true)
            : new Criterion("Cross-client visibility", "At least 95% visible to another computer within 60 seconds",
                $"{visibility.ShareWithin(TimeSpan.FromSeconds(60)):P1} of {visibility.Total} (p95 {visibility.Percentile(0.95) / 1000:F1} s)", visibility.ShareWithin(TimeSpan.FromSeconds(60)) >= 0.95, TimingOnly: true));

        var biggest = _facts.Caches.Count == 0 ? 0 : _facts.Caches.Max(c => c.IndexBytes);
        var budget = _facts.Caches.Count == 0 ? 100L * 1024 * 1024 : _facts.Caches.Min(c => c.BudgetBytes);
        list.Add(new Criterion("Local index cache", "Each computer's rebuildable index totals no more than 100 MB",
            $"largest {Megabytes(biggest)} MB of {Megabytes(budget)} MB; over budget on {_facts.Caches.Count(c => c.OverBudget)} computers", biggest <= 100L * 1024 * 1024 && !_facts.Caches.Any(c => c.OverBudget)));

        var uploads = _metrics.Of("upload-file").Total + _metrics.Of("upload-folder").Total;
        var largest = (long)_options.UploadMegabytes * 1024 * 1024;
        var allowance = Math.Max(largest / 2, 12L * 1024 * 1024);
        list.Add(uploads == 0
            ? new Criterion("Extra local copies during upload", "Zero extra complete local copies of originals", "no uploads ran", null)
            : new Criterion("Extra local copies during upload", $"Local data and temporary folders of an uploading computer grow by less than {Megabytes(allowance)} MB (a copy of a {_options.UploadMegabytes} MB file would exceed it)",
                $"peak growth {Megabytes(_peakUploaderGrowth)} MB", _peakUploaderGrowth <= allowance));

        var registrations = _metrics.Of("register");
        var failed = registrations.Failures + _metrics.Of("upload-file").Failures + _metrics.Of("upload-folder").Failures;
        list.Add(new Criterion("Registrations and uploads", "Registrations and uploads ran without failures",
            $"{failed} failed across {registrations.Total} registrations and {uploads} uploads", registrations.Total > 0 && uploads > 0 && failed == 0));
        return list;
    }

    private static string Megabytes(long bytes) => (bytes / 1024.0 / 1024.0).ToString("F1");

    private string Table()
    {
        var text = new StringBuilder();
        text.AppendLine("| Request type | Requests | Failed | p50 ms | p95 ms | p99 ms | Max ms |");
        text.AppendLine("| --- | ---: | ---: | ---: | ---: | ---: | ---: |");
        foreach (var (kind, series) in _metrics.All.OrderBy(k => k.Key))
        {
            text.AppendLine($"| {kind} | {series.Total} | {series.Failures} | {series.Percentile(0.5):F0} | {series.Percentile(0.95):F0} | {series.Percentile(0.99):F0} | {series.Max:F0} |");
        }
        return text.ToString();
    }

    public void Write()
    {
        var markdown = new StringBuilder();
        markdown.AppendLine($"# STLA-TDM load simulation");
        markdown.AppendLine();
        markdown.AppendLine($"- Program version: {_facts.Version}");
        markdown.AppendLine($"- Run: {_facts.Started:yyyy-MM-dd HH:mm:ss} to {_facts.Finished:HH:mm:ss} on {Environment.MachineName} ({Environment.OSVersion}, {Environment.ProcessorCount} logical processors)");
        markdown.AppendLine($"- Shared folder: `{_options.Shared}`");
        markdown.AppendLine($"- Clients: {_options.Clients} ({_options.Queriers} query continuously, {_options.Registrars} save a registration about every {_options.RegisterIntervalSeconds} s, {_options.Uploaders} keep uploading)");
        markdown.AppendLine($"- Steady state: {_options.DurationSeconds} s; seeded tests: {_options.Tests}; upload sizes: {_options.UploadMegabytes} MB file, then a folder of {_options.UploadSmallFiles} small files with nested and empty directories");
        markdown.AppendLine();
        markdown.AppendLine("## Verdict");
        if (_options.Smoke && !_options.Enforce) markdown.AppendLine("\nTiming criteria are advisory for CI smoke runs.");
        markdown.AppendLine();
        markdown.AppendLine("| Criterion | Requirement | Result | |");
        markdown.AppendLine("| --- | --- | --- | --- |");
        foreach (var c in Criteria) markdown.AppendLine($"| {c.Name} | {c.Requirement} | {c.Result} | {(c.Passed is null ? "not measured" : c.Passed == true ? "pass" : "FAIL")} |");
        markdown.AppendLine();
        markdown.AppendLine("## Requests");
        markdown.AppendLine();
        markdown.Append(Table());
        markdown.AppendLine();
        markdown.AppendLine("Failed or timed-out requests count toward the totals and as misses in the criteria above.");
        markdown.AppendLine();
        markdown.AppendLine("## Other figures");
        markdown.AppendLine();
        markdown.AppendLine($"- Time for the whole seeded backlog ({_options.Tests} tests) to publish and become visible on another computer: {_facts.SeedVisibleSeconds:F1} s");
        markdown.AppendLine($"- First open of the project on computers with no local index (ms): {(_facts.FirstOpenMillis.Count == 0 ? "n/a" : string.Join(", ", _facts.FirstOpenMillis.Select(m => m.ToString("F0"))))}");
        markdown.AppendLine($"- Original bytes uploaded: {Megabytes(_bytesUploaded)} MB in {_metrics.Of("upload-file").Successes} files and {_smallFiles} small files in {_metrics.Of("upload-folder").Successes} folders");
        markdown.AppendLine($"- Largest verified single file: {_options.UploadMegabytes} MB; files per uploaded folder: {_options.UploadSmallFiles}; concurrent uploads: {_options.Uploaders}");
        markdown.AppendLine($"- Peak growth of an uploading computer's data and temporary folders: {Megabytes(_peakUploaderGrowth)} MB");
        markdown.AppendLine($"- Local index per computer (MB): {(_facts.Caches.Count == 0 ? "n/a" : string.Join(", ", _facts.Caches.Select(c => Megabytes(c.IndexBytes))))}");
        markdown.AppendLine($"- Drafts and queued changes per computer (KB): {(_facts.Caches.Count == 0 ? "n/a" : string.Join(", ", _facts.Caches.Select(c => (c.DraftBytes / 1024.0).ToString("F0"))))}");
        markdown.AppendLine("- Bytes of original files read by queries: not measured by this tool; the ledger is answered from the local index (see the architecture notes).");
        markdown.AppendLine("- Time to clear the backlog after a disconnection: not measured here; run it by hand (disconnect, register, reconnect, time until visible).");
        if (!_metrics.Problems.IsEmpty)
        {
            markdown.AppendLine();
            markdown.AppendLine("## Problems seen (first 20)");
            markdown.AppendLine();
            foreach (var problem in _metrics.Problems.Take(20)) markdown.AppendLine($"- {problem}");
        }
        File.WriteAllText(Path.Combine(_options.Out, "report.md"), markdown.ToString(), new UTF8Encoding(false));

        var json = new
        {
            version = _facts.Version,
            started = _facts.Started,
            finished = _facts.Finished,
            options = _options,
            criteria = Criteria,
            requests = _metrics.All.OrderBy(k => k.Key).ToDictionary(k => k.Key, k => new
            {
                total = k.Value.Total, failed = k.Value.Failures, p50 = k.Value.Percentile(0.5), p95 = k.Value.Percentile(0.95), p99 = k.Value.Percentile(0.99), max = k.Value.Max,
            }),
            seedVisibleSeconds = _facts.SeedVisibleSeconds,
            firstOpenMillis = _facts.FirstOpenMillis,
            bytesUploaded = _bytesUploaded,
            peakUploaderGrowth = _peakUploaderGrowth,
            caches = _facts.Caches,
            problems = _metrics.Problems.Take(50),
        };
        File.WriteAllText(Path.Combine(_options.Out, "report.json"), JsonSerializer.Serialize(json, new JsonSerializerOptions { WriteIndented = true }), new UTF8Encoding(false));
    }

    public void PrintSummary()
    {
        Console.WriteLine();
        foreach (var c in Criteria) Console.WriteLine($"[{(c.Passed is null ? " n/a" : c.Passed == true ? "pass" : "FAIL")}] {c.Name}: {c.Result}");
        Console.WriteLine($"Report: {Path.GetFullPath(Path.Combine(_options.Out, "report.md"))}");
    }
}
