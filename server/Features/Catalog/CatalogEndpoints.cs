using System.Security.Claims;
using StlaTdm.Api.Features.Identity;
using StlaTdm.Api.Features.Team;
using StlaTdm.Api.Storage.SharedFolder;

namespace StlaTdm.Api.Features.Catalog;

public sealed record NameRequest(string? OpId, string? Name, string? ParentId);
public sealed record CreateProjectRequest(string? OpId, string? Name, string? Description, string? Icon = null);
public sealed record ChangeProjectRequest(string? OpId, string? Name, bool? Archived, int BaseVersion, ProjectDetails? Details = null);

public sealed record ChangeRequest(string? OpId, string? Name, bool? Archived, int BaseVersion);
public sealed record RecycleRequest(string OpId, int BaseVersion, bool Recycled);

public sealed record MoveFolderRequest(string? OpId, string? ParentId, int BaseVersion);

public sealed record MoveMaterialRequest(string? OpId, string? FolderId);

public static class CatalogEndpoints
{
    private static readonly HashSet<string> ProjectIcons =
        ["folder", "vehicle", "powertrain", "durability", "calibration", "bench", "cold", "heat", "battery", "energy", "emissions", "analysis"];

    private static IResult? InvalidIcon(string? icon) => icon is not null && !ProjectIcons.Contains(icon)
        ? ApiResults.Error(400, ErrorCodes.FieldInvalid, "Choose a supported project icon.", "icon")
        : null;

    private static string? CleanDescription(string? description) =>
        string.IsNullOrWhiteSpace(description) ? null : description.Trim();

    public static void MapCatalog(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/catalog", (HttpContext c, AccountStore a, TeamService t, CatalogService s) =>
            Guard(c, a, t, false, async _ => Results.Json(await s.GetForAccountAsync(c.User.FindFirstValue(ClaimTypes.NameIdentifier)!))));

        app.MapGet("/api/recycle-bin", (HttpContext c, AccountStore a, TeamService t, CatalogService s) =>
            Guard(c, a, t, true, async _ => Results.Json(await s.GetRecycleBinAsync())));

        app.MapPost("/api/projects/{id:guid}/recycle", (string id, RecycleRequest r, HttpContext c, AccountStore a, TeamService t, CatalogService s) =>
            Guard(c, a, t, true, async me =>
            {
                if (!Guid.TryParse(r.OpId, out var opId)) return ApiResults.Error(400, ErrorCodes.FieldInvalid, "An operation ID is required.", "opId");
                await s.SetProjectRecycledAsync(opId.ToString("N"), id, r.BaseVersion, r.Recycled, me.MemberId!);
                return Results.NoContent();
            }));

        app.MapPost("/api/projects/{projectId:guid}/experiments/{id:guid}/recycle", (string projectId, string id, RecycleRequest r, HttpContext c, AccountStore a, TeamService t, CatalogService s) =>
            Guard(c, a, t, true, async me =>
            {
                if (!Guid.TryParse(r.OpId, out var opId)) return ApiResults.Error(400, ErrorCodes.FieldInvalid, "An operation ID is required.", "opId");
                await s.SetRecordRecycledAsync(opId.ToString("N"), projectId, id, r.BaseVersion, r.Recycled, me.MemberId!);
                return Results.NoContent();
            }));

        app.MapPost("/api/projects", (CreateProjectRequest r, HttpContext c, AccountStore a, TeamService t, CatalogService s) =>
            Guard(c, a, t, false, async me =>
            {
                if (Invalid(r.Name) is { } bad) return bad;
                if (InvalidIcon(r.Icon) is { } invalidIcon) return invalidIcon;
                return Results.Json(await s.CreateProjectAsync(Op(r.OpId), r.Name!.Trim(), me.MemberId!, CleanDescription(r.Description), r.Icon),
                    statusCode: 201);
            }));
        app.MapPatch("/api/projects/{id}", (string id, ChangeProjectRequest r, HttpContext c, AccountStore a, TeamService t, CatalogService s) =>
            Guard(c, a, t, true, async me =>
            {
                if (r.Name is not null && Invalid(r.Name) is { } bad) return bad;
                if (InvalidIcon(r.Details?.Icon) is { } invalidIcon) return invalidIcon;
                var details = r.Details is { } input ? input with { Description = CleanDescription(input.Description) } : null;
                await s.ChangeProjectAsync(Op(r.OpId), id, r.Name?.Trim(), r.Archived, r.BaseVersion, me.MemberId!, details);
                return Results.NoContent();
            }));

        app.MapPost("/api/projects/{id}/categories", (string id, NameRequest r, HttpContext c, AccountStore a, TeamService t, CatalogService s) =>
            Guard(c, a, t, false, async me =>
            {
                if (Invalid(r.Name) is { } bad) return bad;
                return Results.Json(await s.CreateCategoryAsync(Op(r.OpId), id, r.ParentId, r.Name!.Trim(), me.MemberId!), statusCode: 201);
            }));
        app.MapPatch("/api/projects/{id}/categories/{categoryId}", (string id, string categoryId, ChangeRequest r, HttpContext c, AccountStore a, TeamService t, CatalogService s) =>
            Guard(c, a, t, true, async me =>
            {
                if (r.Name is not null && Invalid(r.Name) is { } bad) return bad;
                await s.ChangeCategoryAsync(Op(r.OpId), id, categoryId, r.Name?.Trim(), r.Archived, r.BaseVersion, me.MemberId!);
                return Results.NoContent();
            }));

        app.MapPost("/api/projects/{id}/tests", (string id, NameRequest r, HttpContext c, AccountStore a, TeamService t, CatalogService s) =>
            Guard(c, a, t, false, async me =>
            {
                var name = r.Name?.Trim();
                if (name is not { Length: >= 1 and <= 200 })
                    return ApiResults.Error(400, ErrorCodes.FieldInvalid, "Enter a test name of up to 200 characters.", "name");
                if (string.IsNullOrWhiteSpace(r.ParentId))
                    return ApiResults.Error(400, ErrorCodes.FieldInvalid, "Select a test category.", "categoryId");
                return Results.Json(await s.CreateTestAsync(Op(r.OpId), id, r.ParentId, name, me.MemberId!), statusCode: 201);
            }));

        app.MapPost("/api/projects/{id}/test-data-folder", (string id, HttpContext c, AccountStore a, TeamService t, CatalogService s) =>
            Guard(c, a, t, false, async me => Results.Json(await s.EnsureTestDataFolderAsync(id, me.MemberId!))));

        app.MapPost("/api/projects/{id}/resource-folders", (string id, NameRequest r, HttpContext c, AccountStore a, TeamService t, CatalogService s) =>
            Guard(c, a, t, false, async me =>
            {
                if (Invalid(r.Name) is { } bad) return bad;
                return Results.Json(await s.CreateFolderAsync(Op(r.OpId), id, r.ParentId, r.Name!.Trim(), me.MemberId!), statusCode: 201);
            }));
        app.MapPatch("/api/projects/{id}/resource-folders/{folderId}", (string id, string folderId, ChangeRequest r, HttpContext c, AccountStore a, TeamService t, CatalogService s) =>
            Guard(c, a, t, r.Archived is not null, async me =>
            {
                if (r.Name is not null && Invalid(r.Name) is { } bad) return bad;
                await s.ChangeFolderAsync(Op(r.OpId), id, folderId, r.Name?.Trim(), r.Archived, r.BaseVersion, me.MemberId!);
                return Results.NoContent();
            }));

        app.MapPost("/api/projects/{id}/resource-folders/{folderId}/move", (string id, string folderId, MoveFolderRequest r, HttpContext c, AccountStore a, TeamService t, OrganizationService s) =>
            Guard(c, a, t, false, async me =>
            {
                await s.MoveFolderAsync(Op(r.OpId), id, folderId, string.IsNullOrWhiteSpace(r.ParentId) ? null : r.ParentId, r.BaseVersion, me.MemberId!);
                return Results.NoContent();
            }));

        app.MapPost("/api/projects/{id}/uploads/{itemId}/move", (string id, string itemId, MoveMaterialRequest r, HttpContext c, AccountStore a, TeamService t, OrganizationService s) =>
            Guard(c, a, t, false, async me =>
            {
                if (string.IsNullOrWhiteSpace(r.FolderId))
                    return ApiResults.Error(400, ErrorCodes.FieldInvalid, "Choose a destination folder.", "folderId");
                await s.MoveMaterialAsync(Op(r.OpId), id, itemId, r.FolderId, me.MemberId!);
                return Results.NoContent();
            }));

        app.MapGet("/api/projects/{id}/organization-history", (string id, HttpContext c, AccountStore a, TeamService t, OrganizationService s) =>
            Guard(c, a, t, false, async _ => Results.Json(await s.HistoryAsync(id))));
    }

    private static string Op(string? opId) => Guid.TryParse(opId, out var id) ? id.ToString("N") : Guid.NewGuid().ToString("N");

    private static IResult? Invalid(string? name) =>
        WindowsNameRules.IsValidSegment(name?.Trim())
            ? null
            : ApiResults.Error(400, ErrorCodes.NameInvalid, "The name cannot be used as a Windows folder name.", "name");

    // Catalog changes need an approved computer (an administrator for renames and archiving) and a reachable share.
    private static async Task<IResult> Guard(HttpContext context, AccountStore accounts, TeamService team, bool admin, Func<TeamStatus, Task<IResult>> action)
    {
        try
        {
            if (await TeamEndpoints.Deny(context, accounts, team, admin) is { } denied)
            {
                return denied;
            }
            var account = accounts.FindById(context.User.FindFirstValue(ClaimTypes.NameIdentifier)!)!;
            return await action(await team.GetStatusAsync(account));
        }
        catch (CommitConflictException e)
        {
            return ApiResults.Error(e.Code is ErrorCodes.NotFound or ErrorCodes.ProjectRecycled ? 404 : 409, e.Code, e.Message);
        }
        catch (CommitLockBusyException e)
        {
            return ApiResults.Error(409, ErrorCodes.LockBusy, e.Message);
        }
        catch (SharedFolderException e)
        {
            return ApiResults.Error(409, e.Code, e.Message);
        }
    }
}
