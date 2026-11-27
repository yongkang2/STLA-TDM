using System.Diagnostics;
using System.Net.Http.Json;

namespace StlaTdm.LoadSimulation;

public sealed record Node(string Id);

public sealed record JoinRequest(string Key);

public sealed record TeamAnswer(string State, string? MemberId);

public sealed record ListItem(string Id, string Vin);

public sealed record ListAnswer(List<ListItem> Items, int Total, bool Stale);

public sealed record CacheAnswer(long BudgetBytes, long IndexBytes, bool OverBudget, long DraftBytes, long DatabaseFileBytes);

public sealed record UploadStart(string ItemId);

// Drives real STLA-TDM processes through PRD 7.1's steady-state mix and measures what the acceptance table asks for.
public sealed class Runner(Options options)
{
    private readonly Metrics _metrics = new();
    private readonly List<Client> _clients = [];
    private readonly Random _random = new(12345);
    private string _projectId = "";
    private string _categoryId = "";
    private string[] _vins = [];
    private string[] _experimentIds = [];
    private long _bytesUploaded;
    private long _smallFilesUploaded;
    private long _peakUploaderGrowth;

    public RunFacts Facts { get; } = new();

    public async Task<int> RunAsync()
    {
        var root = Path.Combine(Path.GetTempPath(), "stla-load-" + Guid.NewGuid().ToString("N")[..8]);
        Directory.CreateDirectory(root);
        Directory.CreateDirectory(options.Shared);
        Directory.CreateDirectory(options.Out);
        Facts.Started = DateTimeOffset.Now;
        try
        {
            Console.WriteLine($"Starting {options.Clients} clients (ports from {options.BasePort})...");
            await StartClientsAsync(root);
            Facts.Version = _clients[0].Version;

            Console.WriteLine("Registering accounts, creating the team, approving every computer...");
            await BootstrapAsync();

            Console.WriteLine($"Seeding {options.Tests} tests through one client...");
            await SeedAsync();

            Console.WriteLine("Opening the project on a computer that has never seen it...");
            await FirstOpenAsync();

            Console.WriteLine($"Steady state for {options.DurationSeconds} s: {options.Queriers} query, {options.Registrars} register, {options.Uploaders} upload.");
            await SteadyStateAsync();

            Console.WriteLine("Reading each computer's cache report...");
            await CollectCacheAsync();
        }
        finally
        {
            foreach (var client in _clients) client.Dispose();
            if (!options.Keep)
            {
                try
                {
                    Directory.Delete(root, recursive: true);
                }
                catch (IOException)
                {
                }
            }
        }
        Facts.Finished = DateTimeOffset.Now;
        var report = new Report(options, Facts, _metrics, _bytesUploaded, _smallFilesUploaded, _peakUploaderGrowth);
        report.Write();
        report.PrintSummary();
        return (options.Enforce && !report.AllPassed) || (options.Smoke && !report.SmokePassed) ? 1 : 0;
    }

    private async Task StartClientsAsync(string root)
    {
        for (var from = 0; from < options.Clients; from += 10)
        {
            var batch = await Task.WhenAll(Enumerable.Range(from, Math.Min(10, options.Clients - from)).Select(i => Client.StartAsync(options, i, root)));
            _clients.AddRange(batch);
        }
    }

    private async Task BootstrapAsync()
    {
        await Task.WhenAll(_clients.Select(c => c.SignInAsync($"load{c.Index}", $"Load {c.Index}", options.Shared)));
        var admin = _clients[0];
        Client.Require(await admin.PostAsync("/api/team/create"));
        foreach (var client in _clients.Skip(1)) Client.Require(await client.PostAsync("/api/team/join"));

        for (var attempt = 0; attempt < 60; attempt++)
        {
            var requests = await admin.ReadAsync<List<JoinRequest>>(await admin.GetAsync("/api/team/requests"));
            foreach (var request in requests) Client.Require(await admin.PostAsync($"/api/team/requests/{request.Key}/approve", new { }));
            var approved = 0;
            foreach (var client in _clients)
            {
                var team = await client.ReadAsync<TeamAnswer>(await client.GetAsync("/api/team"));
                if (team.State == "approved")
                {
                    client.MemberId = team.MemberId;
                    approved++;
                }
            }
            if (approved == _clients.Count) return;
            await Task.Delay(1000);
        }
        throw new TimeoutException("Not every computer was approved within a minute.");
    }

    private async Task SeedAsync()
    {
        var admin = _clients[0];
        var project = await admin.ReadAsync<Node>(await admin.PostAsync("/api/projects", new { opId = Op(), name = "loadtest" }));
        _projectId = project.Id;
        var category = await admin.ReadAsync<Node>(await admin.PostAsync($"/api/projects/{_projectId}/categories", new { opId = Op(), name = "winter" }));
        _categoryId = category.Id;
        _vins = Enumerable.Range(1, options.Tests).Select(i => $"LVSLOAD{i:D10}").ToArray();

        var stopwatch = Stopwatch.StartNew();
        for (var from = 0; from < options.Tests; from += 250)
        {
            var rows = Enumerable.Range(from, Math.Min(250, options.Tests - from)).Select(i => new
            {
                row = i + 2,
                validity = "pending",
                fields = new { name = $"Seed test {i + 1}", testDate = new DateOnly(2026, 1, 1).AddDays(i % 300).ToString("yyyy-MM-dd"), vin = _vins[i], vehicleModel = "BYD Han", executorId = admin.MemberId },
            }).ToArray();
            Client.Require(await admin.PostAsync($"/api/projects/{_projectId}/experiments/import", new { batchId = Op(), categoryId = _categoryId, rows }));
        }

        // The first computer to see all of them tells how long publishing and background sync take for the whole backlog.
        var watcher = _clients[1];
        while (stopwatch.Elapsed < TimeSpan.FromMinutes(10))
        {
            var list = await watcher.ReadAsync<ListAnswer>(await watcher.GetAsync(ListUrl(null, 1)));
            if (list.Total >= options.Tests) break;
            await Task.Delay(1000);
        }
        Facts.SeedVisibleSeconds = stopwatch.Elapsed.TotalSeconds;

        var ids = await admin.ReadAsync<ListAnswer>(await admin.GetAsync(ListUrl(null, 100)));
        _experimentIds = ids.Items.Select(i => i.Id).ToArray();
        if (_experimentIds.Length == 0) throw new InvalidOperationException("The seeded tests are not visible.");
    }

    private async Task FirstOpenAsync()
    {
        foreach (var client in _clients.Skip(2).Take(Math.Min(3, _clients.Count - 2)))
        {
            var stopwatch = Stopwatch.StartNew();
            Client.Require(await client.GetAsync(ListUrl(null, 25)));
            Facts.FirstOpenMillis.Add(stopwatch.Elapsed.TotalMilliseconds);
        }
    }

    private async Task SteadyStateAsync()
    {
        using var stop = new CancellationTokenSource(TimeSpan.FromSeconds(options.DurationSeconds));
        var token = stop.Token;
        var roles = new List<(Client Client, string Role)>();
        for (var i = 0; i < _clients.Count; i++)
        {
            var role = i < options.Queriers ? "query" : i < options.Queriers + options.Registrars ? "register" : "upload";
            roles.Add((_clients[i], role));
        }
        var pending = new System.Collections.Concurrent.ConcurrentQueue<PendingRegistration>();
        var registrarsDone = new TaskCompletionSource();
        var growthBaselines = roles.Where(r => r.Role == "upload").ToDictionary(r => r.Client.Index, r => LocalBytes(r.Client));

        var tasks = new List<Task>();
        foreach (var (client, role) in roles)
        {
            tasks.Add(role switch
            {
                "query" => Task.Run(() => QueryLoopAsync(client, token)),
                "register" => Task.Run(() => RegisterLoopAsync(client, pending, token)),
                _ => Task.Run(() => UploadLoopAsync(client, token, growthBaselines[client.Index])),
            });
        }
        var observe = Task.Run(() => ObserveAsync(pending, registrarsDone.Task));
        await Task.WhenAll(tasks);
        registrarsDone.SetResult();
        await observe;
    }

    private async Task QueryLoopAsync(Client client, CancellationToken token)
    {
        var series = _metrics.Of("query");
        var random = new Random(client.Index);
        while (!token.IsCancellationRequested)
        {
            var vin = _vins[random.Next(_vins.Length)];
            var stopwatch = Stopwatch.StartNew();
            var ok = false;
            try
            {
                using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(10));
                using var response = await client.GetAsync(ListUrl(vin, 25), timeout.Token);
                var list = await response.Content.ReadFromJsonAsync<ListAnswer>(Client.Json, timeout.Token);
                ok = response.IsSuccessStatusCode && list is not null && list.Items.Any(i => i.Vin == vin);
                if (ok && response.Headers.TryGetValues("Server-Timing", out var headers))
                {
                    foreach (var entry in string.Join(",", headers).Split(',', StringSplitOptions.TrimEntries))
                    {
                        var timing = entry.Split(";dur=");
                        if (timing.Length == 2 && timing[0] is ("refresh" or "sqlite") &&
                            double.TryParse(timing[1], System.Globalization.CultureInfo.InvariantCulture, out var elapsed) &&
                            double.IsFinite(elapsed) && elapsed is >= 0 and <= 10000)
                            _metrics.Of($"query-{timing[0]}").Ok(TimeSpan.FromMilliseconds(elapsed));
                    }
                }
            }
            catch (Exception e) when (e is HttpRequestException or TaskCanceledException or System.Text.Json.JsonException)
            {
            }
            if (ok) series.Ok(stopwatch.Elapsed);
            else series.Fail();
            await SleepAsync(TimeSpan.FromMilliseconds(random.Next(50, 250)), token);
        }
    }

    private sealed record PendingRegistration(string Vin, Stopwatch Since, int Registrar);

    private async Task RegisterLoopAsync(Client client, System.Collections.Concurrent.ConcurrentQueue<PendingRegistration> pending, CancellationToken token)
    {
        var series = _metrics.Of("register");
        var random = new Random(1000 + client.Index);
        var sequence = 0;
        while (!token.IsCancellationRequested)
        {
            await SleepAsync(TimeSpan.FromSeconds(options.RegisterIntervalSeconds * (0.7 + 0.6 * random.NextDouble())), token);
            if (token.IsCancellationRequested) break;
            var vin = $"LVSREG{client.Index:D3}{sequence++:D8}";
            var since = Stopwatch.StartNew();
            try
            {
                using var response = await client.PostAsync($"/api/projects/{_projectId}/experiments", new
                {
                    opId = Op(),
                    categoryId = _categoryId,
                    fields = new { name = "Live " + vin, testDate = DateOnly.FromDateTime(DateTime.Today).ToString("yyyy-MM-dd"), vin, vehicleModel = "BYD Han", executorId = client.MemberId },
                });
                Client.Require(response);
                series.Ok(since.Elapsed);
                pending.Enqueue(new PendingRegistration(vin, since, client.Index));
            }
            catch (Exception e) when (e is HttpRequestException or InvalidOperationException or TaskCanceledException)
            {
                series.Fail();
                _metrics.Problems.Add($"register by client {client.Index}: {e.Message}");
            }
        }
    }

    // For each saved registration, another computer is asked once a second until it shows it, or a minute has passed.
    private async Task ObserveAsync(System.Collections.Concurrent.ConcurrentQueue<PendingRegistration> pending, Task producersDone)
    {
        var visibility = _metrics.Of("visibility");
        var open = new List<PendingRegistration>();
        var limit = TimeSpan.FromSeconds(60);
        while (true)
        {
            while (pending.TryDequeue(out var next)) open.Add(next);
            foreach (var item in open.ToList())
            {
                var observer = _clients[(item.Registrar + 1) % _clients.Count];
                var seen = false;
                try
                {
                    using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(10));
                    using var response = await observer.GetAsync(ListUrl(item.Vin, 5), timeout.Token);
                    var list = await response.Content.ReadFromJsonAsync<ListAnswer>(Client.Json, timeout.Token);
                    seen = list is not null && list.Items.Any(i => i.Vin == item.Vin);
                }
                catch (Exception e) when (e is HttpRequestException or TaskCanceledException or System.Text.Json.JsonException)
                {
                }
                if (seen)
                {
                    visibility.Ok(item.Since.Elapsed);
                    open.Remove(item);
                }
                else if (item.Since.Elapsed > limit)
                {
                    visibility.Fail();
                    open.Remove(item);
                }
            }
            if (open.Count == 0 && pending.IsEmpty && producersDone.IsCompleted) return;
            await Task.Delay(1000);
        }
    }

    private async Task UploadLoopAsync(Client client, CancellationToken token, long baseline)
    {
        var large = _metrics.Of("upload-file");
        var folder = _metrics.Of("upload-folder");
        var sequence = 0;
        using var sampler = new CancellationTokenSource();
        var sampling = Task.Run(async () =>
        {
            while (!sampler.IsCancellationRequested)
            {
                var growth = LocalBytes(client) - baseline;
                long seen;
                while (growth > (seen = Interlocked.Read(ref _peakUploaderGrowth)) && Interlocked.CompareExchange(ref _peakUploaderGrowth, growth, seen) != seen)
                {
                }
                await SleepAsync(TimeSpan.FromMilliseconds(500), sampler.Token);
            }
        });
        while (!token.IsCancellationRequested)
        {
            var experiment = _experimentIds[(client.Index + sequence) % _experimentIds.Length];
            await UploadOneAsync(client, experiment, $"sample-{client.Index}-{sequence}.zip", "file", large, directory: false);
            if (token.IsCancellationRequested) break;
            await UploadOneAsync(client, experiment, $"survey-{client.Index}-{sequence}", "directory", folder, directory: true);
            sequence++;
        }
        sampler.Cancel();
        await sampling;
    }

    private async Task UploadOneAsync(Client client, string experimentId, string name, string kind, Series series, bool directory)
    {
        var transfer = _metrics.Of(directory ? "upload-folder-transfer" : "upload-file-transfer");
        var verify = _metrics.Of(directory ? "upload-folder-verify" : "upload-file-verify");
        var entries = new List<object>();
        try
        {
            var total = Stopwatch.StartNew();
            var begun = await client.ReadAsync<UploadStart>(await client.PostAsync("/api/uploads", new { projectId = _projectId, experimentId, name, kind }));
            var sending = Stopwatch.StartNew();
            if (!directory)
            {
                var size = (long)options.UploadMegabytes * 1024 * 1024;
                using var content = new StreamContent(new PseudoRandomStream(size)) { Headers = { ContentLength = size } };
                Client.Require(await client.SendAsync(HttpMethod.Put, $"/api/uploads/{begun.ItemId}/files", content));
                entries.Add(new { path = "", kind = "file", size });
                Interlocked.Add(ref _bytesUploaded, size);
            }
            else
            {
                for (var i = 0; i < options.UploadSmallFiles; i++)
                {
                    var size = 1024 + (i * 37 % 7000);
                    var path = $"day {i % 5 + 1}/run {i % 12}/channel-{i}.bin";
                    using var content = new StreamContent(new PseudoRandomStream(size)) { Headers = { ContentLength = size } };
                    Client.Require(await client.SendAsync(HttpMethod.Put, $"/api/uploads/{begun.ItemId}/files?path={Uri.EscapeDataString(path)}", content));
                    entries.Add(new { path, kind = "file", size = (long)size });
                    Interlocked.Add(ref _bytesUploaded, size);
                    Interlocked.Increment(ref _smallFilesUploaded);
                }
                foreach (var empty in new[] { "empty/a", "empty/b/c", "day 1/none" })
                {
                    Client.Require(await client.PostAsync($"/api/uploads/{begun.ItemId}/directories", new { path = empty }));
                    entries.Add(new { path = empty, kind = "directory", size = 0L });
                }
            }
            transfer.Ok(sending.Elapsed);
            var checking = Stopwatch.StartNew();
            Client.Require(await client.PostAsync($"/api/uploads/{begun.ItemId}/complete", new { entries }));
            verify.Ok(checking.Elapsed);
            series.Ok(total.Elapsed);
        }
        catch (Exception e) when (e is HttpRequestException or InvalidOperationException or TaskCanceledException)
        {
            series.Fail();
            _metrics.Problems.Add($"upload {name} by client {client.Index}: {e.Message}");
        }
    }

    private async Task CollectCacheAsync()
    {
        foreach (var client in _clients)
        {
            var cache = await client.ReadAsync<CacheAnswer>(await client.GetAsync("/api/cache"));
            Facts.Caches.Add(new CacheFacts(client.Index, cache.BudgetBytes, cache.IndexBytes, cache.OverBudget, cache.DraftBytes, cache.DatabaseFileBytes));
        }
    }

    private string ListUrl(string? vin, int pageSize) =>
        $"/api/projects/{_projectId}/experiments?categoryId={_categoryId}&pageSize={pageSize}" + (vin is null ? "" : "&q=" + Uri.EscapeDataString(vin));

    private static string Op() => Guid.NewGuid().ToString("N");

    // What this computer holds locally for the client: its data directory plus its own temporary folder.
    private static long LocalBytes(Client client) => DirectoryBytes(client.DataDir) + DirectoryBytes(client.TempDir);

    private static long DirectoryBytes(string path)
    {
        if (!Directory.Exists(path)) return 0;
        long total = 0;
        foreach (var file in new DirectoryInfo(path).EnumerateFiles("*", SearchOption.AllDirectories))
        {
            try
            {
                total += file.Length;
            }
            catch (IOException)
            {
            }
        }
        return total;
    }

    private static async Task SleepAsync(TimeSpan delay, CancellationToken token)
    {
        try
        {
            await Task.Delay(delay, token);
        }
        catch (TaskCanceledException)
        {
        }
    }
}

// Original files are sent from a generator, not from disk, so the simulation itself keeps no copy either.
public sealed class PseudoRandomStream(long length) : Stream
{
    private long _position;
    private ulong _state = 0x9E3779B97F4A7C15UL ^ (ulong)length;

    public override bool CanRead => true;
    public override bool CanSeek => false;
    public override bool CanWrite => false;
    public override long Length => length;
    public override long Position { get => _position; set => throw new NotSupportedException(); }

    public override int Read(byte[] buffer, int offset, int count)
    {
        var n = (int)Math.Min(count, length - _position);
        for (var i = 0; i < n; i++)
        {
            _state ^= _state << 13;
            _state ^= _state >> 7;
            _state ^= _state << 17;
            buffer[offset + i] = (byte)_state;
        }
        _position += n;
        return n;
    }

    public override void Flush() { }
    public override long Seek(long offset, SeekOrigin origin) => throw new NotSupportedException();
    public override void SetLength(long value) => throw new NotSupportedException();
    public override void Write(byte[] buffer, int offset, int count) => throw new NotSupportedException();
}
