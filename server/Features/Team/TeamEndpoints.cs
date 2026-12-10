using System.Security.Claims;
using System.Text.Json;
using Microsoft.AspNetCore.Http.Features;
using StlaTdm.Api.Features.Identity;
using StlaTdm.Api.Storage.SharedFolder;

namespace StlaTdm.Api.Features.Team;

public sealed record ApplicationRequest(string? DisplayName);
public sealed record ApproveRequest(string? MemberId, string? Role, string? RequestId);
public sealed record UpdateMemberRequest(string DisplayName, string? Nickname, string Role, bool? Enabled);
public sealed record RemoveMemberRequest(string Reason, bool Confirmed);

public sealed record TeamStatusResponse(
    string State, string DeviceId, string? MemberId, string? DisplayName, string? Role, bool Offline,
    DateTimeOffset? RequestedAt, JoinDetails? Application);

public static class TeamEndpoints
{
    public static void MapTeam(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/team");
        group.MapGet("/", async (HttpContext context, AccountStore accounts, TeamService team) =>
            await Run(async () =>
            {
                var account = Account(context, accounts);
                return Results.Json(Describe(await team.GetStatusAsync(account)));
            }));
        group.MapPost("/create", async (HttpContext context, AccountStore accounts, TeamService team) =>
            await Run(async () => Results.Json(Describe(await team.CreateTeamAsync(Account(context, accounts))))));
        group.MapPost("/join", async (HttpContext context, AccountStore accounts, TeamService team) =>
            await Run(async () =>
            {
                ApplicationRequest? body = null;
                if (context.Features.Get<IHttpRequestBodyDetectionFeature>()?.CanHaveBody == true)
                {
                    if (!context.Request.HasJsonContentType()) return ApiResults.Error(415, ErrorCodes.FieldInvalid, "The application must use JSON.");
                    try
                    {
                        body = await context.Request.ReadFromJsonAsync<ApplicationRequest>(context.RequestAborted);
                    }
                    catch (JsonException)
                    {
                        return ApiResults.Error(400, ErrorCodes.FieldInvalid, "Invalid application details.");
                    }
                }
                return Results.Json(Describe(await team.RequestToJoinAsync(Account(context, accounts), body?.DisplayName)));
            }));
        group.MapGet("/members", async (HttpContext context, AccountStore accounts, TeamService team) =>
            await Run(async () =>
            {
                if (await Deny(context, accounts, team, admin: false) is { } denied) return denied;
                return Results.Json(await team.ListMembersAsync());
            }));
        group.MapGet("/requests", async (HttpContext context, AccountStore accounts, TeamService team) =>
            await Run(async () =>
            {
                if (await Deny(context, accounts, team, admin: true) is { } denied) return denied;
                return Results.Json(await team.ListRequestsAsync());
            }));
        group.MapPost("/requests/{key}/approve", async (string key, ApproveRequest? body, HttpContext context, AccountStore accounts, TeamService team) =>
            await Run(async () =>
            {
                if (!RosterStore.IsValidRequestKey(key)) return ApiResults.Error(404, ErrorCodes.NotFound, "Unknown request.");
                if (await Deny(context, accounts, team, admin: true) is { } denied) return denied;
                await team.ApproveAsync(key, Account(context, accounts), body?.MemberId, body?.Role, body?.RequestId);
                return Results.NoContent();
            }));
        group.MapPost("/requests/{key}/reject", async (string key, string? requestId, HttpContext context, AccountStore accounts, TeamService team) =>
            await Run(async () =>
            {
                if (!RosterStore.IsValidRequestKey(key)) return ApiResults.Error(404, ErrorCodes.NotFound, "Unknown request.");
                if (await Deny(context, accounts, team, admin: true) is { } denied) return denied;
                await team.RejectAsync(key, Account(context, accounts), requestId);
                return Results.NoContent();
            }));
        group.MapPost("/devices/{deviceId}/{localAccountId}/revoke", async (string deviceId, string localAccountId, HttpContext context, AccountStore accounts, TeamService team) =>
            await Run(async () =>
            {
                if (await Deny(context, accounts, team, admin: true) is { } denied) return denied;
                await team.RevokeAsync(deviceId, localAccountId, Account(context, accounts));
                return Results.NoContent();
            }));
        group.MapPost("/members/{memberId}", async (string memberId, UpdateMemberRequest body, HttpContext context, AccountStore accounts, TeamService team) =>
            await Run(async () =>
            {
                if (await Deny(context, accounts, team, admin: true) is { } denied) return denied;
                if (body.DisplayName is null || body.Role is null || body.Enabled is not { } enabled)
                    return ApiResults.Error(400, ErrorCodes.FieldInvalid, "A display name, role, and enabled status are required.");
                await team.UpdateMemberAsync(memberId, Account(context, accounts), body.DisplayName, body.Nickname, body.Role, enabled);
                return Results.NoContent();
            }));
        group.MapPost("/members/{memberId}/remove", async (string memberId, RemoveMemberRequest body, HttpContext context, AccountStore accounts, TeamService team) =>
            await Run(async () =>
            {
                if (await Deny(context, accounts, team, admin: true) is { } denied) return denied;
                if (!body.Confirmed || body.Reason is null) return ApiResults.Error(400, ErrorCodes.FieldInvalid, "Confirm the removal and supply a reason.");
                await team.RemoveMemberAsync(memberId, Account(context, accounts), body.Reason);
                return Results.NoContent();
            }));
    }

    private static Account Account(HttpContext context, AccountStore accounts) =>
        accounts.FindById(context.User.FindFirstValue(ClaimTypes.NameIdentifier)!)!;

    // Team data is for approved members; roster changes need an administrator who can reach the shared drive.
    internal static async Task<IResult?> Deny(HttpContext context, AccountStore accounts, TeamService team, bool admin)
    {
        var status = await team.GetStatusAsync(Account(context, accounts));
        if (status.State == TeamStates.Unreachable)
        {
            return ApiResults.Error(409, ErrorCodes.SharedDisconnected, "The shared folder cannot be reached.");
        }
        var allowed = admin ? status.IsAdmin : status.IsApproved;
        return allowed ? null : ApiResults.Error(403, ErrorCodes.DeviceNotApproved, admin ? "Administrator access is required." : "This device is not approved for the team.");
    }

    private static TeamStatusResponse Describe(TeamStatus s) =>
        new(s.State, s.DeviceId, s.MemberId, s.DisplayName, s.Role, s.Offline, s.RequestedAt, s.Application);

    private static async Task<IResult> Run(Func<Task<IResult>> action)
    {
        try
        {
            return await action();
        }
        catch (TeamException e)
        {
            var status = e.Code switch
            {
                ErrorCodes.NotFound => 404,
                ErrorCodes.DeviceNotApproved or ErrorCodes.Forbidden => 403,
                ErrorCodes.DisplayNameInvalid or ErrorCodes.FieldInvalid => 400,
                _ => 409,
            };
            return ApiResults.Error(status, e.Code, e.Message);
        }
        catch (SharedFolderException e)
        {
            return ApiResults.Error(409, e.Code, e.Message);
        }
    }
}
