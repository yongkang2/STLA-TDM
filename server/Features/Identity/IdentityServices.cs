using System.Security.Claims;
using Microsoft.AspNetCore.Antiforgery;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.DataProtection.KeyManagement;
using Microsoft.AspNetCore.DataProtection.Repositories;
using Microsoft.AspNetCore.DataProtection.XmlEncryption;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Options;
using StlaTdm.Api.Storage;

namespace StlaTdm.Api.Features.Identity;

public static class IdentityServices
{
    public const string CookieName = "stla-tdm.session";
    public const string AntiforgeryCookieName = "stla-tdm.antiforgery";
    public const string AntiforgeryHeaderName = "X-CSRF-TOKEN";

    public static IServiceCollection AddIdentityFeature(this IServiceCollection services)
    {
        services.AddSingleton(TimeProvider.System);
        services.AddSingleton(new PasswordHasher<string>());
        services.AddSingleton(sp => new AccountStore(sp.GetRequiredService<StorageContext>().Database, sp.GetRequiredService<TimeProvider>()));
        services.AddSingleton(sp => new SessionStore(sp.GetRequiredService<StorageContext>().Database, sp.GetRequiredService<TimeProvider>()));
        services.AddSingleton<LocalActivity>();
        services.AddSingleton<LoginThrottle>();

        // The key ring lives in the data root and is protected by the current Windows user's DPAPI key,
        // so a new package for the same user keeps existing sessions valid.
        services.AddDataProtection(options => options.ApplicationDiscriminator = StorageContext.ProductId);
        services.AddSingleton<IConfigureOptions<KeyManagementOptions>, ConfigureKeyRing>();

        services.AddAntiforgery(options =>
        {
            options.HeaderName = AntiforgeryHeaderName;
            options.Cookie.Name = AntiforgeryCookieName;
            options.Cookie.HttpOnly = true;
            options.Cookie.SameSite = SameSiteMode.Strict;
        });

        services.AddAuthentication(CookieAuthenticationDefaults.AuthenticationScheme).AddCookie(options =>
        {
            options.Cookie.Name = CookieName;
            options.Cookie.HttpOnly = true;
            options.Cookie.SameSite = SameSiteMode.Strict;
            options.Events = new CookieAuthenticationEvents
            {
                OnValidatePrincipal = async context =>
                {
                    var sessions = context.HttpContext.RequestServices.GetRequiredService<SessionStore>();
                    var sessionId = context.Principal?.FindFirstValue(IdentityEndpoints.SessionClaim);
                    if (sessionId is null || !sessions.IsActive(sessionId))
                    {
                        context.RejectPrincipal();
                        await context.HttpContext.SignOutAsync();
                    }
                },
                OnRedirectToLogin = context => ApiResults
                    .Error(StatusCodes.Status401Unauthorized, ErrorCodes.Unauthenticated, "Sign in to continue.")
                    .ExecuteAsync(context.HttpContext),
                OnRedirectToAccessDenied = context => ApiResults
                    .Error(StatusCodes.Status403Forbidden, ErrorCodes.Forbidden, "You do not have permission to do this.")
                    .ExecuteAsync(context.HttpContext),
            };
        });
        services.AddAuthorizationBuilder().SetFallbackPolicy(new Microsoft.AspNetCore.Authorization.AuthorizationPolicyBuilder()
            .RequireAuthenticatedUser().Build());
        return services;
    }

    // State-changing API calls must come from this origin and carry the antiforgery token.
    public static IApplicationBuilder UseRequestGuard(this IApplicationBuilder app) => app.Use(async (context, next) =>
    {
        var method = context.Request.Method;
        var unsafeMethod = !HttpMethods.IsGet(method) && !HttpMethods.IsHead(method) && !HttpMethods.IsOptions(method);
        if (unsafeMethod && context.Request.Path.StartsWithSegments("/api"))
        {
            var origin = context.Request.Headers.Origin.ToString();
            if (origin.Length > 0 && !OriginMatches(origin, context.Request.Host))
            {
                await Forbidden(context);
                return;
            }
            try
            {
                await context.RequestServices.GetRequiredService<IAntiforgery>().ValidateRequestAsync(context);
            }
            catch (AntiforgeryValidationException)
            {
                await Forbidden(context);
                return;
            }
        }
        await next();
    });

    private static bool OriginMatches(string origin, HostString host) =>
        Uri.TryCreate(origin, UriKind.Absolute, out var uri)
        && string.Equals(uri.Authority, host.Value, StringComparison.OrdinalIgnoreCase);

    private static Task Forbidden(HttpContext context) => ApiResults
        .Error(StatusCodes.Status403Forbidden, ErrorCodes.Forbidden, "The request failed the origin or antiforgery check.")
        .ExecuteAsync(context);

    private sealed class ConfigureKeyRing(StorageContext storage, ILoggerFactory loggerFactory) : IConfigureOptions<KeyManagementOptions>
    {
        public void Configure(KeyManagementOptions options)
        {
            options.XmlRepository = new FileSystemXmlRepository(new DirectoryInfo(storage.Paths.Keys), loggerFactory);
            options.XmlEncryptor = new DpapiXmlEncryptor(protectToLocalMachine: false, loggerFactory);
        }
    }
}
