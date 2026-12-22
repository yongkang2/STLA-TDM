using System.Net;
using System.Net.Http.Json;
using Microsoft.Extensions.DependencyInjection;
using StlaTdm.Api.Features.Identity;

namespace StlaTdm.Api.Tests;

// A browser stand-in: keeps cookies and sends the antiforgery token the way the web client does.
public sealed class TestBrowser
{
    private readonly HttpClient _http;
    private string _csrf = "";

    public TestBrowser(ApiFactory factory, string? cookie = null)
    {
        _http = factory.CreateClient(new() { HandleCookies = cookie is null, AllowAutoRedirect = false });
        if (cookie is not null)
        {
            _http.DefaultRequestHeaders.Add("Cookie", cookie);
        }
    }

    public string? LastSessionCookie { get; private set; }
    public string[] LastSetCookies { get; private set; } = [];

    public async Task<SessionResponse> RefreshSessionAsync()
    {
        using var response = await _http.GetAsync("/api/session");
        var session = (await response.Content.ReadFromJsonAsync<SessionResponse>())!;
        _csrf = session.CsrfToken;
        return session;
    }

    public Task<HttpResponseMessage> GetAsync(string path) => _http.GetAsync(path);

    public Task<HttpResponseMessage> PostAsync(string path, object? body = null, bool withToken = true, string? origin = null) =>
        SendAsync(HttpMethod.Post, path, body, withToken, origin);

    public Task<HttpResponseMessage> PutAsync(string path, object body) => SendAsync(HttpMethod.Put, path, body, true, null);

    public Task<HttpResponseMessage> PatchAsync(string path, object body) => SendAsync(HttpMethod.Patch, path, body, true, null);

    public async Task<HttpResponseMessage> PutContentAsync(string path, HttpContent content)
    {
        if (_csrf.Length == 0)
        {
            await RefreshSessionAsync();
        }
        var request = new HttpRequestMessage(HttpMethod.Put, path) { Content = content };
        request.Headers.Add(IdentityServices.AntiforgeryHeaderName, _csrf);
        return await _http.SendAsync(request);
    }

    public async Task<HttpResponseMessage> RegisterAsync(string username, string password = "correct horse", string displayName = "Test User") =>
        await PostAsync("/api/account/register", new { username, displayName, password });

    public async Task<HttpResponseMessage> LoginAsync(string username, string password = "correct horse", bool remember = false)
    {
        var response = await PostAsync("/api/session/login", new { username, password, remember });
        LastSetCookies = response.Headers.TryGetValues("Set-Cookie", out var values) ? values.ToArray() : [];
        LastSessionCookie = LastSetCookies
            .Select(c => c.Split(';')[0])
            .FirstOrDefault(c => c.StartsWith(IdentityServices.CookieName + "=", StringComparison.Ordinal));
        await RefreshSessionAsync();
        return response;
    }

    private async Task<HttpResponseMessage> SendAsync(HttpMethod method, string path, object? body, bool withToken, string? origin)
    {
        if (_csrf.Length == 0)
        {
            await RefreshSessionAsync();
        }
        var request = new HttpRequestMessage(method, path);
        if (body is not null)
        {
            request.Content = JsonContent.Create(body);
        }
        if (withToken)
        {
            request.Headers.Add(IdentityServices.AntiforgeryHeaderName, _csrf);
        }
        if (origin is not null)
        {
            request.Headers.Add("Origin", origin);
        }
        return await _http.SendAsync(request);
    }
}

public class IdentityTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private static string Unique() => "user" + Guid.NewGuid().ToString("N")[..10];

    private static async Task<string?> CodeAsync(HttpResponseMessage response) =>
        (await response.Content.ReadFromJsonAsync<ApiErrorBody>())?.Code;

    [Fact]
    public async Task Computer_details_need_sign_in_and_report_this_computer()
    {
        var browser = new TestBrowser(factory);
        Assert.Equal(HttpStatusCode.Unauthorized, (await browser.GetAsync("/api/computer")).StatusCode);
        var name = Unique();
        await browser.RegisterAsync(name);
        await browser.LoginAsync(name);

        var response = await browser.GetAsync("/api/computer");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await response.Content.ReadAsStringAsync();
        Assert.Contains(Environment.MachineName, body);
        Assert.Contains(AppInfo.Version, body);
    }

    [Fact]
    public async Task Register_stores_only_a_salted_hash()
    {
        var browser = new TestBrowser(factory);
        var username = Unique();

        var response = await browser.RegisterAsync(username, "s3cret-password");

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var stored = factory.Services.GetRequiredService<AccountStore>().FindByUsername(username)!;
        Assert.DoesNotContain("s3cret-password", stored.PasswordHash);
        Assert.NotEqual("s3cret-password", stored.PasswordHash);
    }

    [Fact]
    public async Task Register_rejects_duplicate_usernames_ignoring_case()
    {
        var browser = new TestBrowser(factory);
        var username = Unique();
        await browser.RegisterAsync(username);

        var response = await browser.RegisterAsync(username.ToUpperInvariant());

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        Assert.Equal(ErrorCodes.UsernameTaken, await CodeAsync(response));
    }

    [Theory]
    [InlineData("ab", "Name", "long enough pw", ErrorCodes.UsernameInvalid)]
    [InlineData("has space", "Name", "long enough pw", ErrorCodes.UsernameInvalid)]
    [InlineData("validname", "  ", "long enough pw", ErrorCodes.DisplayNameInvalid)]
    [InlineData("validname", "Name", "short", ErrorCodes.PasswordTooShort)]
    public async Task Register_validates_each_field(string username, string displayName, string password, string expectedCode)
    {
        var browser = new TestBrowser(factory);

        var response = await browser.RegisterAsync(username, password, displayName);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(expectedCode, await CodeAsync(response));
    }

    [Fact]
    public async Task Wrong_password_does_not_sign_in()
    {
        var browser = new TestBrowser(factory);
        var username = Unique();
        await browser.RegisterAsync(username);

        var response = await browser.LoginAsync(username, "not the password");

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.Equal(ErrorCodes.InvalidCredentials, await CodeAsync(response));
        Assert.Null(browser.LastSessionCookie);
        Assert.False((await browser.RefreshSessionAsync()).Authenticated);
    }

    [Fact]
    public async Task Protected_endpoints_return_a_json_401_when_signed_out()
    {
        var browser = new TestBrowser(factory);

        var response = await browser.PutAsync("/api/account/locale", new { locale = "en-US" });

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.Equal(ErrorCodes.Unauthenticated, await CodeAsync(response));
    }

    [Fact]
    public async Task Sign_in_then_sign_out_ends_the_session_and_revokes_the_cookie()
    {
        var browser = new TestBrowser(factory);
        var username = Unique();
        await browser.RegisterAsync(username);
        await browser.LoginAsync(username, remember: true);
        var cookie = browser.LastSessionCookie!;
        Assert.True((await browser.RefreshSessionAsync()).Authenticated);

        var logout = await browser.PostAsync("/api/session/logout");
        await browser.RefreshSessionAsync();

        Assert.Equal(HttpStatusCode.NoContent, logout.StatusCode);
        Assert.False((await browser.RefreshSessionAsync()).Authenticated);
        var replay = new TestBrowser(factory, cookie);
        Assert.False((await replay.RefreshSessionAsync()).Authenticated);
    }

    [Fact]
    public async Task Activity_is_available_to_the_signed_in_account()
    {
        var browser = new TestBrowser(factory);
        var username = Unique();
        await browser.RegisterAsync(username);
        await browser.LoginAsync(username);
        var activity = await browser.GetAsync("/api/account/activity");
        var entries = (await activity.Content.ReadFromJsonAsync<ActivityEntry[]>())!;
        Assert.Contains(entries, entry => entry.Action == "login" && entry.Status == 200);
        Assert.Equal(HttpStatusCode.Unauthorized,
            (await new TestBrowser(factory).GetAsync("/api/account/activity")).StatusCode);
    }

    [Fact]
    public async Task Remember_login_sets_a_persistent_cookie_and_otherwise_a_session_cookie()
    {
        var browser = new TestBrowser(factory);
        var username = Unique();
        await browser.RegisterAsync(username);

        await browser.LoginAsync(username, remember: true);
        var remembered = browser.LastSetCookies.Single(c => c.StartsWith(IdentityServices.CookieName, StringComparison.Ordinal));
        await browser.LoginAsync(username, remember: false);
        var transient = browser.LastSetCookies.Single(c => c.StartsWith(IdentityServices.CookieName, StringComparison.Ordinal));

        Assert.Contains("expires=", remembered, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("expires=", transient, StringComparison.OrdinalIgnoreCase);
        foreach (var cookie in new[] { remembered, transient })
        {
            Assert.Contains("httponly", cookie, StringComparison.OrdinalIgnoreCase);
            Assert.Contains("samesite=strict", cookie, StringComparison.OrdinalIgnoreCase);
        }
    }

    [Fact]
    public async Task Sessions_expire_on_the_server_even_if_the_cookie_is_kept()
    {
        var browser = new TestBrowser(factory);
        var username = Unique();
        await browser.RegisterAsync(username);
        await browser.LoginAsync(username, remember: false);
        Assert.True((await browser.RefreshSessionAsync()).Authenticated);

        factory.Time.Advance(SessionStore.SessionLifetime + TimeSpan.FromMinutes(1));

        Assert.False((await browser.RefreshSessionAsync()).Authenticated);
    }

    [Fact]
    public async Task Repeated_failures_lock_the_username_until_the_lockout_ends()
    {
        var browser = new TestBrowser(factory);
        var username = Unique();
        await browser.RegisterAsync(username);
        for (var i = 0; i < LoginThrottle.MaxFailures; i++)
        {
            await browser.LoginAsync(username, "wrong password");
        }

        var locked = await browser.LoginAsync(username);
        Assert.Equal(HttpStatusCode.TooManyRequests, locked.StatusCode);
        Assert.Equal(ErrorCodes.TooManyAttempts, await CodeAsync(locked));

        factory.Time.Advance(LoginThrottle.LockoutDuration + TimeSpan.FromSeconds(1));
        Assert.Equal(HttpStatusCode.OK, (await browser.LoginAsync(username)).StatusCode);
    }

    [Fact]
    public async Task State_changing_requests_need_the_antiforgery_token_and_a_matching_origin()
    {
        var browser = new TestBrowser(factory);
        await browser.RefreshSessionAsync();
        var body = new { username = Unique(), displayName = "Name", password = "long enough pw" };

        var withoutToken = await browser.PostAsync("/api/account/register", body, withToken: false);
        var foreignOrigin = await browser.PostAsync("/api/account/register", body, origin: "http://evil.example");
        var sameOrigin = await browser.PostAsync("/api/account/register", body, origin: "http://localhost");

        Assert.Equal(HttpStatusCode.Forbidden, withoutToken.StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, foreignOrigin.StatusCode);
        Assert.Equal(HttpStatusCode.Created, sameOrigin.StatusCode);
    }

    [Fact]
    public async Task Locale_preference_is_saved_per_account()
    {
        var browser = new TestBrowser(factory);
        var username = Unique();
        await browser.RegisterAsync(username);
        await browser.LoginAsync(username);

        var saved = await browser.PutAsync("/api/account/locale", new { locale = "en-US" });
        var invalid = await browser.PutAsync("/api/account/locale", new { locale = "fr-FR" });

        Assert.Equal(HttpStatusCode.NoContent, saved.StatusCode);
        Assert.Equal(ErrorCodes.LocaleInvalid, await CodeAsync(invalid));
        Assert.Equal("en-US", (await browser.RefreshSessionAsync()).Account?.PreferredLocale);
    }

    [Fact]
    public async Task Remembered_session_resumes_after_the_program_is_restarted()
    {
        using var profile = new TempDirectory();
        string cookie;
        using (var first = new ApiFactory(profile))
        {
            var browser = new TestBrowser(first);
            await browser.RegisterAsync("resume-user");
            await browser.LoginAsync("resume-user", remember: true);
            cookie = browser.LastSessionCookie!;
            var keyFile = Directory.GetFiles(first.Services.GetRequiredService<StlaTdm.Api.Storage.StorageContext>().Paths.Keys, "*.xml").Single();
            Assert.Contains("encryptedSecret", File.ReadAllText(keyFile));
        }

        using var second = new ApiFactory(profile);
        var resumed = await new TestBrowser(second, cookie).RefreshSessionAsync();

        Assert.True(resumed.Authenticated);
        Assert.Equal("resume-user", resumed.Account?.Username);
    }
}
