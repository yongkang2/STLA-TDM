using System.Security.Claims;
using Microsoft.AspNetCore.Http.Features;
using StlaTdm.Api.Features.Catalog;
using StlaTdm.Api.Features.Experiments;
using StlaTdm.Api.Features.Identity;
using StlaTdm.Api.Features.Team;
using StlaTdm.Api.Storage.SharedFolder;

namespace StlaTdm.Api.Features.Uploads;

public sealed record BeginUploadRequest(string? ProjectId, string? ExperimentId, string? FolderId, string? Name, string? Kind, string? Comment, string? ItemId, List<SourceEntry>? Source);

public sealed record DirectoryRequest(string? Path);

public sealed record CompleteUploadRequest(List<ExpectedEntry>? Entries);

public sealed record WithdrawRequest(string? OpId);

public sealed record CleanupRequest(double? MinAgeHours);

public static class UploadEndpoints
{
    public static void MapUploads(this IEndpointRouteBuilder app)
    {
        app.MapPost("/api/uploads", (BeginUploadRequest r, HttpContext c, AccountStore a, TeamService t, UploadService s) =>
            Run(c, a, t, async (account, _) =>
            {
                // Exactly one target: a test, or a resource folder of the vehicle model.
                if (string.IsNullOrEmpty(r.ProjectId) || string.IsNullOrEmpty(r.ExperimentId) == string.IsNullOrEmpty(r.FolderId))
                {
                    return ApiResults.Error(400, ErrorCodes.FieldInvalid, "A test or a resource folder is required.", "experimentId");
                }
                var start = await s.BeginAsync(account, r.ProjectId, string.IsNullOrEmpty(r.ExperimentId) ? UploadParents.Folder : UploadParents.Experiment,
                    string.IsNullOrEmpty(r.ExperimentId) ? r.FolderId! : r.ExperimentId, r.Name ?? "", r.Kind ?? "", r.Comment, r.ItemId, r.Source);
                return Results.Json(start, statusCode: 201);
            }));

        app.MapPut("/api/uploads/{itemId}/files", (string itemId, string? path, HttpContext c, AccountStore a, TeamService t, UploadService s) =>
        {
            // Originals can be many gigabytes; the body is streamed, never buffered or size-capped by the request limit.
            if (c.Features.Get<IHttpMaxRequestBodySizeFeature>() is { IsReadOnly: false } limit)
            {
                limit.MaxRequestBodySize = null;
            }
            return Run(c, a, t, async (account, _) => Results.Json(await s.PutFileAsync(account, itemId, path, c.Request.Body, c.RequestAborted)));
        });

        app.MapPost("/api/uploads/{itemId}/directories", (string itemId, DirectoryRequest r, HttpContext c, AccountStore a, TeamService t, UploadService s) =>
            Run(c, a, t, async (account, _) => Results.Json(await s.AddDirectoryAsync(account, itemId, r.Path))));

        app.MapPost("/api/uploads/{itemId}/complete", (string itemId, CompleteUploadRequest r, HttpContext c, AccountStore a, TeamService t, UploadService s) =>
            Run(c, a, t, async (account, me) => Results.Json(await s.CompleteAsync(account, me, itemId, r.Entries ?? []))));

        app.MapGet("/api/projects/{projectId}/experiments/{experimentId}/uploads", (string projectId, string experimentId, HttpContext c, AccountStore a, TeamService t, UploadService s) =>
            Run(c, a, t, async (account, _) => Results.Json(await s.ListAsync(account, projectId, UploadParents.Experiment, experimentId))));

        app.MapGet("/api/projects/{projectId}/resource-folders/{folderId}/uploads", (string projectId, string folderId, HttpContext c, AccountStore a, TeamService t, UploadService s) =>
            Run(c, a, t, async (account, _) => Results.Json(await s.ListAsync(account, projectId, UploadParents.Folder, folderId))));

        app.MapGet("/api/projects/{projectId}/record-files", (string projectId, string? recordId, HttpContext c, AccountStore a, TeamService t, UploadService s) =>
            Run(c, a, t, async (_, _) => Results.Json(await s.ListRecordOriginalsAsync(projectId, string.IsNullOrWhiteSpace(recordId) ? null : recordId))));

        app.MapGet("/api/projects/{projectId}/uploads/batch-download", (string projectId, string[] item, bool? check, HttpContext c, AccountStore a, TeamService t, UploadAccess x) =>
            Run(c, a, t, async (_, _) =>
            {
                var ids = item.Distinct(StringComparer.OrdinalIgnoreCase).ToArray();
                if (ids.Length is < 2 or > 50 || ids.Any(id => !Guid.TryParseExact(id, "N", out _)))
                    return ApiResults.Error(400, ErrorCodes.FieldInvalid, "Select between 2 and 50 upload items.");
                var (plans, unavailable) = await x.PlanBatchAsync(projectId, ids);
                if (check == true) return Results.Json(new { unavailable });
                if (unavailable.Count > 0) return Results.Conflict(new { unavailable });
                c.Features.Get<IHttpBodyControlFeature>()!.AllowSynchronousIO = true;
                return Results.Stream(output => x.WriteBatchAsync(plans, output, c.RequestAborted), "application/zip", "STLA-TDM-uploads.zip");
            }));

        app.MapGet("/api/projects/{projectId}/uploads/{itemId}/entries", (string projectId, string itemId, HttpContext c, AccountStore a, TeamService t, UploadAccess x) =>
            Run(c, a, t, async (_, _) => Results.Json(await x.EntriesAsync(projectId, itemId))));

        app.MapGet("/api/projects/{projectId}/uploads/{itemId}/download", (string projectId, string itemId, string? path, HttpContext c, AccountStore a, TeamService t, UploadAccess x) =>
            Run(c, a, t, async (_, _) =>
            {
                switch (await x.PlanAsync(projectId, itemId, path))
                {
                    case FilePlan file:
                        return Results.File(await x.OpenAsync(file), "application/octet-stream", file.FileName, enableRangeProcessing: true);
                    case ZipPlan zip:
                        // ZipArchive writes entry headers synchronously; this is one local request, so blocking its thread is fine.
                        c.Features.Get<IHttpBodyControlFeature>()!.AllowSynchronousIO = true;
                        return Results.Stream(output => x.WriteZipAsync(zip, output, c.RequestAborted), "application/zip", zip.FileName);
                    default:
                        throw new InvalidOperationException();
                }
            }));

        app.MapPost("/api/projects/{projectId}/uploads/{itemId}/withdraw", (string projectId, string itemId, WithdrawRequest? r, HttpContext c, AccountStore a, TeamService t, UploadAccess x) =>
            Run(c, a, t, async (account, me) => Results.Json(await x.WithdrawAsync(account, me, projectId, itemId, r?.OpId))));

        app.MapGet("/api/projects/{projectId}/resources/search", (string projectId, string? q, string? folderId, HttpContext c, AccountStore a, TeamService t, UploadAccess x) =>
            Run(c, a, t, async (_, _) => string.IsNullOrWhiteSpace(q)
                ? ApiResults.Error(400, ErrorCodes.FieldInvalid, "Enter part of a file name.", "q")
                : Results.Json(await x.SearchResourcesAsync(projectId, q.Trim(), string.IsNullOrWhiteSpace(folderId) ? null : folderId))));

        // Any approved computer finishes publishes another computer left unfinished.
        app.MapPost("/api/projects/{projectId}/takeover", (string projectId, HttpContext c, AccountStore a, TeamService t, UploadMaintenance m) =>
            Run(c, a, t, async (_, me) => Results.Json(await m.TakeOverAsync(projectId, me.MemberId!))));

        app.MapGet("/api/maintenance/backup", (HttpContext c, AccountStore a, TeamService t, WorkspaceBackup backup) =>
            Run(c, a, t, (_, _) => Task.FromResult(Results.Json(backup.Latest())), admin: true));

        app.MapPost("/api/maintenance/backup", (HttpContext c, AccountStore a, TeamService t, WorkspaceBackup backup) =>
            Run(c, a, t, async (_, _) => Results.Json(await backup.CreateAsync(c.RequestAborted)), admin: true));

        app.MapGet("/api/projects/{projectId}/maintenance", (string projectId, HttpContext c, AccountStore a, TeamService t, UploadMaintenance m) =>
            Run(c, a, t, async (_, _) => Results.Json(await m.ViewAsync(projectId)), admin: true));

        app.MapGet("/api/projects/{projectId}/maintenance/consistency", (string projectId, bool? quick, HttpContext c, AccountStore a, TeamService t, UploadAccess x) =>
            Run(c, a, t, async (_, _) => Results.Json(await x.CheckOriginalsAsync(projectId, c.RequestAborted, verifyContents: quick != true)), admin: true));

        app.MapPost("/api/projects/{projectId}/maintenance/cleanup", (string projectId, CleanupRequest? r, HttpContext c, AccountStore a, TeamService t, UploadMaintenance m) =>
            Run(c, a, t, async (_, _) =>
            {
                var hours = r?.MinAgeHours ?? 24;
                if (hours < 0 || hours > 24 * 365) return ApiResults.Error(400, ErrorCodes.FieldInvalid, "The age limit is not valid.", "minAgeHours");
                return Results.Json(await m.CleanupStagingAsync(projectId, TimeSpan.FromHours(hours)));
            }, admin: true));
    }

    private static async Task<IResult> Run(HttpContext context, AccountStore accounts, TeamService team, Func<Account, TeamStatus, Task<IResult>> action, bool admin = false)
    {
        try
        {
            if (await TeamEndpoints.Deny(context, accounts, team, admin) is { } denied) return denied;
            var account = accounts.FindById(context.User.FindFirstValue(ClaimTypes.NameIdentifier)!)!;
            return await action(account, await team.GetStatusAsync(account));
        }
        catch (UploadException e)
        {
            var status = e.Code switch
            {
                ErrorCodes.NotFound => 404,
                ErrorCodes.Forbidden => 403,
                ErrorCodes.FieldInvalid or ErrorCodes.NameInvalid or ErrorCodes.PathInvalid => 400,
                _ => 409,
            };
            return ApiResults.Error(status, e.Code, e.Message, e.Field);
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
        catch (OperationCanceledException)
        {
            return Results.StatusCode(499);
        }
    }
}
