using System.Diagnostics;
using System.Net.Http.Json;
using System.Text.Json;

namespace StlaTdm.LoadSimulation;

// One simulated engineer's computer: a real STLA-TDM process with its own profile and port, driven through its HTTP API
// the way the browser page does (session cookie plus the antiforgery header).
public sealed class Client : IDisposable
{
    public static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    private readonly Process _process;
    private readonly HttpClient _http;
    private string _csrf = "";

    private Client(int index, int port, string profileDir, string tempDir, Process process)
    {
        Index = index;
        Port = port;
        ProfileDir = profileDir;
        TempDir = tempDir;
        _process = process;
        _http = new HttpClient(new HttpClientHandler { UseCookies = true, AllowAutoRedirect = false })
        {
            BaseAddress = new Uri($"http://127.0.0.1:{port}"),
            Timeout = TimeSpan.FromSeconds(120),
        };
    }

    public int Index { get; }
    public int Port { get; }
    public string ProfileDir { get; }
    // The client's own temporary folder, so that what it writes there can be measured.
    public string TempDir { get; }
    public string DataDir => Path.Combine(ProfileDir, "data");
    public string? MemberId { get; set; }
    public string Version { get; private set; } = "";

    public static async Task<Client> StartAsync(Options options, int index, string root)
    {
        var port = options.BasePort + index;
        var profile = Path.Combine(root, "client-" + index);
        Directory.CreateDirectory(profile);
        var temp = Path.Combine(root, "tmp-" + index);
        Directory.CreateDirectory(temp);
        var executable = Path.Combine(options.Package, "STLA-TDM.exe");
        if (!File.Exists(executable)) executable = Path.Combine(options.Package, "StlaTdm.Api.exe");
        var start = new ProcessStartInfo(executable)
        {
            UseShellExecute = false,
            CreateNoWindow = true,
            WorkingDirectory = root,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
        };
        start.Environment["TEMP"] = temp;
        start.Environment["TMP"] = temp;
        // Share the runtime cache across simulated clients and keep it out of per-client upload measurements.
        start.Environment["DOTNET_BUNDLE_EXTRACT_BASE_DIR"] = Path.Combine(root, "bundle");
        start.ArgumentList.Add($"--Kestrel:Endpoints:Http:Url=http://127.0.0.1:{port}");
        start.ArgumentList.Add("--Launch:OpenBrowser=false");
        start.ArgumentList.Add($"--Storage:ProfileDir={profile}");
        var process = Process.Start(start) ?? throw new InvalidOperationException("The program did not start.");
        process.OutputDataReceived += (_, _) => { };
        process.ErrorDataReceived += (_, e) => { if (e.Data is { Length: > 0 }) Console.Error.WriteLine($"[client {index}] {e.Data}"); };
        process.BeginOutputReadLine();
        process.BeginErrorReadLine();

        var client = new Client(index, port, profile, temp, process);
        for (var i = 0; i < 120; i++)
        {
            if (process.HasExited) throw new InvalidOperationException($"Client {index} exited with code {process.ExitCode} while starting.");
            try
            {
                var health = await client._http.GetFromJsonAsync<HealthAnswer>("/api/health", Json);
                client.Version = health?.Version ?? "";
                return client;
            }
            catch (HttpRequestException)
            {
                await Task.Delay(500);
            }
        }
        throw new TimeoutException($"Client {index} did not answer within 60 seconds.");
    }

    private sealed record HealthAnswer(string Product, string Version);

    private sealed record SessionAnswer(string CsrfToken);

    private async Task RefreshSessionAsync() => _csrf = (await _http.GetFromJsonAsync<SessionAnswer>("/api/session", Json))!.CsrfToken;

    public async Task SignInAsync(string username, string displayName, string sharedPath)
    {
        Require(await PostAsync("/api/account/register", new { username, displayName, password = "correct horse" }));
        Require(await PostAsync("/api/session/login", new { username, password = "correct horse", remember = false }));
        await RefreshSessionAsync();
        Require(await SendAsync(HttpMethod.Put, "/api/workspace", JsonContent.Create(new { sharedPath })));
    }

    public Task<HttpResponseMessage> GetAsync(string path, CancellationToken cancellationToken = default) => _http.GetAsync(path, cancellationToken);

    public Task<HttpResponseMessage> PostAsync(string path, object? body = null) =>
        SendAsync(HttpMethod.Post, path, body is null ? null : JsonContent.Create(body));

    public async Task<HttpResponseMessage> SendAsync(HttpMethod method, string path, HttpContent? content)
    {
        if (_csrf.Length == 0) await RefreshSessionAsync();
        var request = new HttpRequestMessage(method, path) { Content = content };
        if (_csrf.Length > 0) request.Headers.Add("X-CSRF-TOKEN", _csrf);
        return await _http.SendAsync(request, HttpCompletionOption.ResponseHeadersRead);
    }

    public async Task<T> ReadAsync<T>(HttpResponseMessage response)
    {
        Require(response);
        return (await response.Content.ReadFromJsonAsync<T>(Json))!;
    }

    public static HttpResponseMessage Require(HttpResponseMessage response)
    {
        if (!response.IsSuccessStatusCode)
        {
            throw new InvalidOperationException($"{response.RequestMessage?.Method} {response.RequestMessage?.RequestUri?.PathAndQuery} -> {(int)response.StatusCode}: {response.Content.ReadAsStringAsync().GetAwaiter().GetResult()}");
        }
        return response;
    }

    public void Dispose()
    {
        _http.Dispose();
        try
        {
            if (!_process.HasExited) _process.Kill(entireProcessTree: true);
            _process.WaitForExit(10_000);
        }
        catch (InvalidOperationException)
        {
        }
        _process.Dispose();
    }
}
