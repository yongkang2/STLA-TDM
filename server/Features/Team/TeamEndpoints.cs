using System.Security.Claims;
using StlaTdm.Api.Features.Identity;
using StlaTdm.Api.Storage.SharedFolder;

namespace StlaTdm.Api.Features.Team;

public sealed record ApproveRequest(string? MemberId);

public sealed record TeamStatusResponse(
    string State, string DeviceId, string? MemberId, string? DisplayName, string? Role, bool Offline, DateTimeOffset? RequestedAt);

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
            await Run(async () => Results.Json(Describe(await team.RequestToJoinAsync(Account(context, accounts))))));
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
                var me = await team.GetStatusAsync(Account(context, accounts));
                await team.ApproveAsync(key, me.MemberId!, body?.MemberId);
                return Results.NoContent();
            }));
        group.MapPost("/requests/{key}/reject", async (string key, HttpContext context, AccountStore accounts, TeamService team) =>
            await Run(async () =>
            {
                if (!RosterStore.IsValidRequestKey(key)) return ApiResults.Error(404, ErrorCodes.NotFound, "Unknown request.");
                if (await Deny(context, accounts, team, admin: true) is { } denied) return denied;
                var me = await team.GetStatusAsync(Account(context, accounts));
                await team.RejectAsync(key, me.MemberId!);
                return Results.NoContent();
            }));
        group.MapPost("/devices/{deviceId}/{localAccountId}/revoke", async (string deviceId, string localAccountId, HttpContext context, AccountStore accounts, TeamService team) =>
            await Run(async () =>
            {
                if (await Deny(context, accounts, team, admin: true) is { } denied) return denied;
                var me = await team.GetStatusAsync(Account(context, accounts));
                await team.RevokeAsync(deviceId, localAccountId, me.MemberId!);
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
        new(s.State, s.DeviceId, s.MemberId, s.DisplayName, s.Role, s.Offline, s.RequestedAt);

    private static async Task<IResult> Run(Func<Task<IResult>> action)
    {
        try
        {
            return await action();
        }
        catch (TeamException e)
        {
            return ApiResults.Error(e.Code == ErrorCodes.NotFound ? 404 : 409, e.Code, e.Message);
        }
        catch (SharedFolderException e)
        {
            return ApiResults.Error(409, e.Code, e.Message);
        }
    }
}
