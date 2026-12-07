using System.Security.Claims;
using StlaTdm.Api.Features.Catalog;
using StlaTdm.Api.Features.Experiments;
using StlaTdm.Api.Features.Identity;
using StlaTdm.Api.Features.Team;
using StlaTdm.Api.Features.Uploads;
using StlaTdm.Api.Storage.SharedFolder;

namespace StlaTdm.Api.Features.Search;

public static class SearchEndpoints
{
    public const int DefaultPageSize = 10;
    public const int MaxPageSize = 50;

    // Search stays inside one project. Records come from the local ledger index and files from the published upload state.
    public static void MapSearch(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/projects/{projectId}/search", async (string projectId, string? q, int? recordPage, int? filePage, int? pageSize,
            HttpContext c, AccountStore accounts, TeamService team, ExperimentService experiments, UploadAccess files) =>
        {
            try
            {
                if (await TeamEndpoints.Deny(c, accounts, team, admin: false) is { } denied) return denied;
                var text = q?.Trim();
                if (string.IsNullOrEmpty(text)) return ApiResults.Error(400, ErrorCodes.FieldInvalid, "Enter a vehicle identifier, test name, or file name.", "q");
                var size = Math.Clamp(pageSize ?? DefaultPageSize, 1, MaxPageSize);
                var account = accounts.FindById(c.User.FindFirstValue(ClaimTypes.NameIdentifier)!)!;

                var found = await files.SearchFilesAsync(projectId, text, Math.Max(1, filePage ?? 1), size);
                var records = await experiments.ListAsync(account, projectId,
                    new ExperimentQuery(null, text, null, null, null, null, null, Math.Max(1, recordPage ?? 1), size));
                return Results.Json(new SearchResult(text, records.Stale || found.Stale,
                    new SearchPage<ExperimentView>(records.Items, records.Total, records.Page, records.PageSize), found.Page));
            }
            catch (UploadException e)
            {
                return ApiResults.Error(e.Code == ErrorCodes.NotFound ? 404 : 409, e.Code, e.Message, e.Field);
            }
            catch (ExperimentException e)
            {
                return ApiResults.Error(e.Code == ErrorCodes.NotFound ? 404 : 409, e.Code, e.Message, e.Field);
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
        });
    }
}
