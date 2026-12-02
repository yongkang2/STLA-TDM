using StlaTdm.Api.Features.Catalog;
using StlaTdm.Api.Features.Identity;
using StlaTdm.Api.Features.Team;

namespace StlaTdm.Api.Features.Overview;

public static class OverviewEndpoints
{
    public static void MapOverview(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/overview/activity", async (DateTimeOffset? from, DateTimeOffset? to, string? projectId, HttpContext c, AccountStore a, TeamService t, OverviewService s) =>
        {
            if (await TeamEndpoints.Deny(c, a, t, admin: false) is { } denied) return denied;
            if (from is null || to is null || to <= from || to - from > OverviewService.MaxWindow)
                return ApiResults.Error(400, ErrorCodes.FieldInvalid, $"Send a from/to window of at most {OverviewService.MaxWindow.TotalDays:0} days.", "from");
            var project = string.IsNullOrWhiteSpace(projectId) ? null : projectId.Trim();
            return await s.ActivityAsync(from.Value, to.Value, project) is { } activity
                ? Results.Json(activity)
                : ApiResults.Error(404, ErrorCodes.NotFound, "The project does not exist.");
        });
    }
}
