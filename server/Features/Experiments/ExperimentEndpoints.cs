using System.Security.Claims;
using StlaTdm.Api.Features.Catalog;
using StlaTdm.Api.Features.Identity;
using StlaTdm.Api.Features.Team;
using StlaTdm.Api.Storage.SharedFolder;

namespace StlaTdm.Api.Features.Experiments;

public sealed record RegisterExperimentRequest(string? OpId, string? CategoryId, string? Validity, ExperimentFields? Fields, string? TestId = null);

public sealed record ImportRequest(string? BatchId, string? CategoryId, List<ImportRow>? Rows, string? TestId = null);

public sealed record UpdateExperimentRequest(string? OpId, int BaseVersion, ExperimentFields? Fields);

public sealed record ValidityRequest(string? OpId, int BaseVersion, string? Validity);

public sealed record LedgerRequest(Dictionary<string, string[]>? Selections, string[]? Favorites);

public static class ExperimentEndpoints
{
    public static void MapExperiments(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/projects/{projectId}/experiments");

        group.MapGet("/", (string projectId, string? categoryId, string? q, string? from, string? to, string? validity, string? executorId,
            string? model, int? page, int? pageSize, string? testId, string? sort, string? dir, HttpContext c, AccountStore a, TeamService t, ExperimentService s) =>
            Run(c, a, t, async (account, _) =>
            {
                var list = await s.ListAsync(account, projectId,
                    Advanced(c, new ExperimentQuery(categoryId, Blank(q), Blank(from), Blank(to), Blank(validity), Blank(executorId), Blank(model),
                        page ?? 1, pageSize ?? 25, Sort: sort is not null && ExperimentQuery.SortKeys.Contains(sort) ? sort : null, Descending: dir == "desc")),
                    onTiming: (refresh, sqlite) => c.Response.Headers["Server-Timing"] =
                        FormattableString.Invariant($"refresh;dur={refresh:F3}, sqlite;dur={sqlite:F3}"), testId: Blank(testId));
                return Results.Json(list);
            }));

        // Large checkbox selections, including arbitrary comments, do not fit in a URL.
        group.MapPost("/query", (string projectId, LedgerRequest request, string? categoryId, string? testId,
            int? page, int? pageSize, string? dir, string? options, string? columns, string? locale,
            HttpContext c, AccountStore a, TeamService t, ExperimentService s) =>
            Run(c, a, t, async (account, _) =>
            {
                var keys = columns?.Split(',');
                if ((keys is not null && !LedgerWorkbook.ValidColumns(keys)) ||
                    (options is not null && !LedgerOptions.Columns.ContainsKey(options)) ||
                    request.Selections?.Any(pair => !LedgerOptions.Columns.ContainsKey(pair.Key) || pair.Value is null) == true)
                    return ApiResults.Error(400, ErrorCodes.FieldInvalid, "Choose valid columns.", "columns");

                var choices = options is null ? null : new LedgerOptions(options);
                request.Selections?.Remove(options ?? "");
                var query = new ExperimentQuery(categoryId, null, null, null, null, null, null, page ?? 1, pageSize ?? 25,
                    Sort: "date", Descending: dir != "asc", RecordIds: request.Favorites, Selections: request.Selections);
                var list = await s.ListAsync(account, projectId, query, export: keys is not null, testId: Blank(testId), options: choices);
                if (choices is not null) return Results.Json(choices.Values);
                return keys is null ? Results.Json(list) : Export(list, locale, keys);
            }));

        // VD-126: use the same authorized project read as the ledger, including local pending records.
        group.MapGet("/battery-options", (string projectId, HttpContext c, AccountStore a, TeamService t, ExperimentService s) =>
            Run(c, a, t, async (account, _) =>
            {
                var list = await s.ListAsync(account, projectId,
                    new ExperimentQuery(null, null, null, null, null, null, null, 1, 25), export: true);
                return Results.Json(list.Items.OrderByDescending(e => e.UpdatedAt)
                    .Select(e => e.BatteryConfig).Where(value => !string.IsNullOrWhiteSpace(value))
                    .Distinct(StringComparer.Ordinal).Take(5));
            }));

        group.MapGet("/export", (string projectId, string? categoryId, string? q, string? from, string? to, string? validity,
            string? executorId, string? model, string? locale, string? testId, string? columns, HttpContext c, AccountStore a, TeamService t, ExperimentService s) =>
            Run(c, a, t, async (account, _) =>
            {
                var keys = columns?.Split(',');
                if (keys is not null && !LedgerWorkbook.ValidColumns(keys))
                    return ApiResults.Error(400, ErrorCodes.FieldInvalid, "Choose valid, unique export columns.", "columns");
                var list = await s.ListAsync(account, projectId,
                    Advanced(c, new ExperimentQuery(categoryId, Blank(q), Blank(from), Blank(to), Blank(validity), Blank(executorId), Blank(model), 1, 25)),
                    export: true, testId: Blank(testId));
                return Export(list, locale, keys);
            }));

        group.MapGet("/{id}", (string projectId, string id, HttpContext c, AccountStore a, TeamService t, ExperimentService s) =>
            Run(c, a, t, async (account, _) => Results.Json(await s.GetAsync(account, projectId, id))));

        group.MapGet("/{id}/history", (string projectId, string id, HttpContext c, AccountStore a, TeamService t, ExperimentService s) =>
            Run(c, a, t, async (account, _) => Results.Json(await s.HistoryAsync(account, projectId, id))));

        group.MapPost("/", (string projectId, RegisterExperimentRequest r, HttpContext c, AccountStore a, TeamService t, ExperimentService s) =>
            Run(c, a, t, async (account, me) =>
            {
                if (r.Fields is null) return ApiResults.Error(400, ErrorCodes.FieldInvalid, "Fields are required.", "fields");
                return Results.Json(await s.RegisterAsync(account, me, projectId, Op(r.OpId), Blank(r.CategoryId), r.Fields, Blank(r.TestId)), statusCode: 201);
            }));

        group.MapPost("/import", (string projectId, ImportRequest r, HttpContext c, AccountStore a, TeamService t, ExperimentService s) =>
            Run(c, a, t, async (account, me) =>
            {
                if (r.Rows is null) return ApiResults.Error(400, ErrorCodes.FieldInvalid, "Rows are required.", "rows");
                return Results.Json(await s.ImportAsync(account, me, projectId, Blank(r.CategoryId) ?? "", r.BatchId ?? "", r.Rows, Blank(r.TestId)));
            }));

        group.MapPut("/{id}", (string projectId, string id, UpdateExperimentRequest r, HttpContext c, AccountStore a, TeamService t, ExperimentService s) =>
            Run(c, a, t, async (account, me) =>
            {
                if (r.Fields is null) return ApiResults.Error(400, ErrorCodes.FieldInvalid, "Fields are required.", "fields");
                return Results.Json(await s.UpdateAsync(account, me, projectId, id, Op(r.OpId), r.BaseVersion, r.Fields));
            }));

        group.MapPost("/{id}/validity", (string projectId, string id, ValidityRequest r, HttpContext c, AccountStore a, TeamService t, ExperimentService s) =>
            Run(c, a, t, async (account, me) =>
                Results.Json(await s.SetValidityAsync(account, me, projectId, id, Op(r.OpId), r.BaseVersion, r.Validity ?? ""))));
    }

    private static IResult Export(ExperimentList list, string? locale, string[]? keys)
    {
        if (list.Total > LedgerWorkbook.MaxRows)
            return ApiResults.Error(400, ErrorCodes.FieldInvalid, "Narrow the filters to fit the results in one Excel worksheet.");
        return Results.File(LedgerWorkbook.Create(list.Items, locale == "zh-CN", keys),
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "STLA-TDM-ledger.xlsx");
    }

    private static ExperimentQuery Advanced(HttpContext context, ExperimentQuery query)
    {
        var values = context.Request.Query;
        static string[] Split(string? value) => (value ?? "").Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        return query with
        {
            RecordIds = values.ContainsKey("recordIds") ? Split(values["recordIds"]) : null,
            Vehicles = values.ContainsKey("vehicles") ? Split(values["vehicles"]).Select(id => id.ToUpperInvariant()).ToArray() : null,
            Name = Blank(values["name"]),
            Submitter = Blank(values["submitter"]),
            Battery = Blank(values["battery"]),
            HasFiles = values["originals"].ToString() switch { "present" => true, "missing" => false, _ => null },
        };
    }

    private static string? Blank(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private static string Op(string? opId) => Guid.TryParse(opId, out var id) ? id.ToString("N") : Guid.NewGuid().ToString("N");

    private static async Task<IResult> Run(
        HttpContext context, AccountStore accounts, TeamService team, Func<Account, TeamStatus, Task<IResult>> action)
    {
        try
        {
            if (await TeamEndpoints.Deny(context, accounts, team, admin: false) is { } denied)
            {
                return denied;
            }
            var account = accounts.FindById(context.User.FindFirstValue(ClaimTypes.NameIdentifier)!)!;
            return await action(account, await team.GetStatusAsync(account));
        }
        catch (ExperimentException e)
        {
            var status = e.Code switch
            {
                ErrorCodes.FieldInvalid => 400,
                ErrorCodes.NotFound => 404,
                ErrorCodes.Forbidden => 403,
                _ => 409,
            };
            return ApiResults.Error(status, e.Code, e.Message, e.Field);
        }
        catch (CommitConflictException e)
        {
            return ApiResults.Error(e.Code is ErrorCodes.NotFound or ErrorCodes.ProjectRecycled ? 404 : 409, e.Code, e.Message);
        }
        catch (SharedFolderException e)
        {
            return ApiResults.Error(409, e.Code, e.Message);
        }
    }
}
