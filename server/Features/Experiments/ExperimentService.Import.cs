using System.Security.Cryptography;
using System.Text;
using StlaTdm.Api.Features.Catalog;
using StlaTdm.Api.Features.Identity;
using StlaTdm.Api.Features.Sync;
using StlaTdm.Api.Features.Team;

namespace StlaTdm.Api.Features.Experiments;

// Retained batch import compatibility for existing API callers and replay tests.
public sealed partial class ExperimentService
{
    public const int MaxImportRows = 2000;

    // Creates one registration per row, all or nothing per row: a row that fails validation is reported and skipped, the
    // others are queued like any registration and published in one run. Row operation IDs come from the batch ID and the
    // row number, so sending the same batch again (after a lost answer) creates nothing twice.
    public async Task<ImportResult> ImportAsync(Account account, TeamStatus me, string projectId, string categoryId, string batchId, List<ImportRow> rows, string? testId = null)
    {
        if (!Guid.TryParse(batchId, out var batch)) throw new ExperimentException(ErrorCodes.FieldInvalid, "A batch ID is required.", "batchId");
        if (rows.Count is 0 or > MaxImportRows) throw new ExperimentException(ErrorCodes.FieldInvalid, $"Send between 1 and {MaxImportRows} rows.", "rows");
        if (categoryId.Length > 0) await RequireOpenCategoryAsync(projectId, categoryId);
        else await RequireOpenProjectAsync(projectId);
        var test = testId is null || categoryId.Length == 0 ? null : await RequireTestForCategoryAsync(projectId, categoryId, testId);
        var active = await ActiveMembersAsync();

        var known = outbox.List(account.Id).Select(o => o.OpId).ToHashSet();
        var results = new List<ImportRowResult>();
        var queued = new List<(int Row, string OpId, string Id)>();
        foreach (var row in rows)
        {
            if (row.Fields is null)
            {
                results.Add(new ImportRowResult(row.Row, "invalid", null, "fields", ErrorCodes.FieldInvalid));
                continue;
            }
            var fields = ExperimentRules.Normalize(test is null ? row.Fields : row.Fields with { Name = test.Name });
            var bad = ExperimentRules.FirstInvalidField(fields)
                ?? (row.Validity is not null && !Validities.IsKnown(row.Validity) ? "validity" : null)
                ?? (active is not null && fields.ExecutorId.Length > 0 && !active.Contains(fields.ExecutorId) ? "executorId" : null);
            if (bad is not null)
            {
                results.Add(new ImportRowResult(row.Row, "invalid", null, bad, ErrorCodes.FieldInvalid));
                continue;
            }
            var opId = ImportOperationId(batch, row.Row);
            var id = Guid.ParseExact(opId, "N").ToString("D");
            Enqueue(account, me, projectId, opId, ExperimentActions.Create, id, 0, new CreateExperiment(id, categoryId, me.MemberId!, row.Validity, fields, test?.Id, Evidence(row.Evidence)), known);
            queued.Add((row.Row, opId, id));
        }

        await TryPublishAsync();
        var refused = outbox.List(account.Id, OutboxStatus.Conflict).ToDictionary(o => o.OpId, o => o.LastErrorCode);
        foreach (var (row, opId, id) in queued)
        {
            results.Add(refused.TryGetValue(opId, out var code)
                ? new ImportRowResult(row, "refused", id, null, code)
                : new ImportRowResult(row, "created", id, null, null));
        }
        results.Sort((a, b) => a.Row.CompareTo(b.Row));
        return new ImportResult(results.Count(r => r.Status == "created"), results.Count(r => r.Status != "created"), results);
    }

    private static string? Evidence(string? text) => string.IsNullOrWhiteSpace(text) ? null : text.Trim()[..Math.Min(text.Trim().Length, 100)];

    private static string ImportOperationId(Guid batch, int row)
    {
        var hash = SHA256.HashData(Encoding.UTF8.GetBytes($"{batch:N}:{row}"));
        return new Guid(hash.AsSpan(0, 16)).ToString("N");
    }

    private async Task<TestDefinition> RequireTestForCategoryAsync(string projectId, string categoryId, string testId)
    {
        var test = await catalog.RequireTestAsync(projectId, testId);
        return test.CategoryId == categoryId ? test
            : throw new ExperimentException(ErrorCodes.FieldInvalid, "The test belongs to a different category.", "categoryId");
    }
}
