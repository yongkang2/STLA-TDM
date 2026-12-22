using System.Security.Claims;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Antiforgery;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Identity;

namespace StlaTdm.Api.Features.Identity;

public sealed record RegisterRequest(string? Username, string? DisplayName, string? Password);

public sealed record LoginRequest(string? Username, string? Password, bool Remember);

public sealed record LocaleRequest(string? Locale);

public sealed record AccountInfo(string Id, string Username, string DisplayName, string? PreferredLocale);

public sealed record SessionResponse(bool Authenticated, AccountInfo? Account, string CsrfToken);

public static partial class IdentityEndpoints
{
    public const int MinPasswordLength = 8;
    public const string SessionClaim = "sid";
    private static readonly string[] Locales = ["zh-CN", "en-US"];

    // Hashing a throwaway password for unknown usernames keeps response timing alike.
    private static readonly string DummyHash = new PasswordHasher<string>().HashPassword("", "stla-tdm-dummy-password");

    [GeneratedRegex(@"^[A-Za-z0-9._-]{3,32}$")]
    private static partial Regex UsernamePattern();

    public static void MapIdentity(this IEndpointRouteBuilder app)
    {
        var api = app.MapGroup("/api");
        api.MapGet("/session", GetSession).AllowAnonymous();
        api.MapPost("/account/register", Register).AllowAnonymous();
        api.MapPost("/session/login", Login).AllowAnonymous();
        api.MapPost("/session/logout", Logout);
        api.MapPut("/account/locale", SetLocale);
    }

    private static IResult GetSession(HttpContext context, IAntiforgery antiforgery, AccountStore accounts)
    {
        var token = antiforgery.GetAndStoreTokens(context).RequestToken ?? "";
        var id = context.User.FindFirstValue(ClaimTypes.NameIdentifier);
        var account = id is null ? null : accounts.FindById(id);
        return Results.Json(new SessionResponse(
            account is not null,
            account is null ? null : new AccountInfo(account.Id, account.Username, account.DisplayName, account.PreferredLocale),
            token));
    }

    private static IResult Register(RegisterRequest request, AccountStore accounts, PasswordHasher<string> hasher)
    {
        var username = request.Username?.Trim() ?? "";
        var displayName = request.DisplayName?.Trim() ?? "";
        var password = request.Password ?? "";

        if (!UsernamePattern().IsMatch(username))
        {
            return ApiResults.Error(400, ErrorCodes.UsernameInvalid, "The username must be 3 to 32 letters, digits, dots, underscores, or hyphens.", "username");
        }
        if (displayName.Length is < 1 or > 64)
        {
            return ApiResults.Error(400, ErrorCodes.DisplayNameInvalid, "The display name must be 1 to 64 characters.", "displayName");
        }
        if (password.Length < MinPasswordLength)
        {
            return ApiResults.Error(400, ErrorCodes.PasswordTooShort, $"The password must be at least {MinPasswordLength} characters.", "password");
        }

        try
        {
            var account = accounts.Create(username, displayName, hasher.HashPassword(username, password));
            return Results.Json(new AccountInfo(account.Id, account.Username, account.DisplayName, null), statusCode: StatusCodes.Status201Created);
        }
        catch (UsernameTakenException)
        {
            return ApiResults.Error(409, ErrorCodes.UsernameTaken, "That username is already registered.", "username");
        }
    }

    private static async Task<IResult> Login(
        LoginRequest request, HttpContext context, AccountStore accounts, SessionStore sessions,
        LoginThrottle throttle, PasswordHasher<string> hasher)
    {
        var username = request.Username?.Trim() ?? "";
        var password = request.Password ?? "";

        if (throttle.IsLocked(username))
        {
            return ApiResults.Error(429, ErrorCodes.TooManyAttempts, "Too many failed sign-in attempts. Try again later.");
        }

        var account = accounts.FindByUsername(username);
        if (account is not null) context.Items[LocalActivity.LoginAccount] = account.Id;
        var result = hasher.VerifyHashedPassword(username, account?.PasswordHash ?? DummyHash, password);
        if (account is null || result == PasswordVerificationResult.Failed)
        {
            throttle.RecordFailure(username);
            return ApiResults.Error(401, ErrorCodes.InvalidCredentials, "The username or password is incorrect.");
        }

        if (result == PasswordVerificationResult.SuccessRehashNeeded)
        {
            accounts.SetPasswordHash(account.Id, hasher.HashPassword(account.Username, password));
        }
        throttle.Reset(username);

        var ticket = sessions.Create(account.Id, request.Remember);
        var principal = new ClaimsPrincipal(new ClaimsIdentity(
            [
                new Claim(ClaimTypes.NameIdentifier, account.Id),
                new Claim(ClaimTypes.Name, account.Username),
                new Claim(SessionClaim, ticket.Id),
            ],
            CookieAuthenticationDefaults.AuthenticationScheme));
        await context.SignInAsync(
            principal,
            new AuthenticationProperties { IsPersistent = request.Remember, ExpiresUtc = ticket.ExpiresAt });

        return Results.Json(new AccountInfo(account.Id, account.Username, account.DisplayName, account.PreferredLocale));
    }

    private static async Task<IResult> Logout(HttpContext context, SessionStore sessions)
    {
        if (context.User.FindFirstValue(SessionClaim) is { } sessionId)
        {
            sessions.Revoke(sessionId);
        }
        await context.SignOutAsync();
        return Results.NoContent();
    }

    private static IResult SetLocale(LocaleRequest request, HttpContext context, AccountStore accounts)
    {
        if (request.Locale is null || !Locales.Contains(request.Locale))
        {
            return ApiResults.Error(400, ErrorCodes.LocaleInvalid, "The locale must be zh-CN or en-US.", "locale");
        }
        accounts.SetPreferredLocale(context.User.FindFirstValue(ClaimTypes.NameIdentifier)!, request.Locale);
        return Results.NoContent();
    }
}
