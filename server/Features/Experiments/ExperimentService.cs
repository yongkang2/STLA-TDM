using System.Diagnostics;
using System.Text.Json;
using StlaTdm.Api.Features.Catalog;
using StlaTdm.Api.Features.Identity;
using StlaTdm.Api.Features.Sync;
using StlaTdm.Api.Features.Team;
using StlaTdm.Api.Features.Workspace;
using StlaTdm.Api.Storage.SharedFolder;

namespace StlaTdm.Api.Features.Experiments;

public sealed record ExperimentView(
    string Id, string ProjectId, string CategoryId, string Name, string TestDate, string Vin, string VehicleModel,
    string ExecutorId, string ExecutorName, string RegisteredBy, string RegisteredByName,
    DateTimeOffset CreatedAt, DateTimeOffset UpdatedAt, string Validity,
    string? BatteryConfig, string? Comment, string? Dataset, string? LegacyUrl, int Version, string SyncState, string? SyncError, int AttachmentCount = 0, string? TestId = null);

public sealed record ExperimentList(List<ExperimentView> Items, bool Stale, int Total, int Page, int PageSize);

// A history event for the drawer: members by name, and the executor's before/after values as names too.
public sealed record ExperimentHistoryEntry(long Seq, DateTimeOffset At, string ActorId, string ActorName, string Kind, List<FieldChange> Changes);

// One spreadsheet row to register. Row is the row number in the sheet, so the answer can point at it.
// `Evidence` is what the source row showed about validity (for example a fill color); it is kept in the record's history and never decides validity.
public sealed record ImportRow(int Row, string? Validity, ExperimentFields? Fields, string? Evidence = null);

public sealed record ImportRowResult(int Row, string Status, string? Id, string? Field, string? Code);

public sealed record ImportResult(int Created, int NotCreated, List<ImportRowResult> Rows);

public sealed class ExperimentException(string code, string message, string? field = null) : Exception(message)
{
    public string Code { get; } = code;
    public string? Field { get; } = field;
}

// Registering and editing tests. Every change is saved locally first (so it survives being offline) and then
// published to the shared drive by the sync engine; reads come from the replayed project log.
public sealed class ExperimentService(
    CatalogService catalog, TeamService team, OutboxStore outbox, SyncEngine engine, WorkspaceStore workspace, TimeProvider time,
    ExperimentIndex index, CacheBudget cache)
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    private string Shared() =>
        workspace.Get()?.SharedPath ?? throw new SharedFolderException(ErrorCodes.SharedDisconnected, "No shared folder is configured.");

    // Brings the local index up to date from the project log. Returns false when the shared drive cannot be reached,
    // in which case the last indexed copy is used.
    private async Task<bool> RefreshIndexAsync(string projectId)
    {
        try
        {
            var shared = Shared();
            await catalog.RequireProjectAsync(shared, projectId);
            var replayer = catalog.Project(shared, projectId);
            await replayer.RefreshAsync();
            var changed = replayer.Read(s =>
            {
                var cursor = index.Cursor(projectId);
                var applied = replayer.Applied;
                if (applied <= cursor) return false;
                index.Apply(projectId, applied, s.Experiments.Values.Where(e => e.LastSeq > cursor));
                return true;
            });
            if (changed) cache.Recount(projectId);
            cache.Touch(projectId);
            cache.Enforce(projectId);
            return true;
        }
        catch (SharedFolderException e) when (e.Code != ErrorCodes.UnsupportedFormat)
        {
            catalog.RequireNotKnownRecycled(projectId);
            return false;
        }
    }

    // The category and everything beneath it, so a filter on a category covers its subcategories.
    private IReadOnlyCollection<string>? Subtree(string projectId, string? categoryId)
    {
        if (categoryId is null) return null;
        try
        {
            var replayer = catalog.Project(Shared(), projectId);
            return replayer.Read(s =>
            {
                var found = new HashSet<string> { categoryId };
                for (var grew = true; grew;)
                {
                    grew = false;
                    foreach (var c in s.Categories.Values.Where(c => c.ParentId is not null && found.Contains(c.ParentId)))
                    {
                        grew |= found.Add(c.Id);
                    }
                }
                return found;
            });
        }
        catch (SharedFolderException)
        {
            return null;
        }
    }

    public async Task<ExperimentList> ListAsync(Account account, string projectId, ExperimentQuery input, bool export = false, Action<double, double>? onTiming = null, string? testId = null, LedgerOptions? options = null)
    {
        var q = input.Normalized();
        if (export) q = q with { Page = 1, PageSize = LedgerWorkbook.MaxRows + 1 };
        using var inUse = cache.Use(projectId);
        var names = await MemberNamesAsync();
        var pending = PendingOperations(account.Id, projectId);
        var started = Stopwatch.GetTimestamp();
        var online = await RefreshIndexAsync(projectId);
        var refreshMs = Stopwatch.GetElapsedTime(started).TotalMilliseconds;
        IReadOnlyCollection<string>? categories;
        if (testId is not null)
        {
            var test = await catalog.RequireTestAsync(projectId, testId, refresh: false, draftAccountId: account.Id);
            q = q with { CategoryId = test.CategoryId, TestName = test.Name };
            categories = [test.CategoryId];
        }
        else
        {
            categories = Subtree(projectId, q.CategoryId);
        }

        var waiting = PendingCreates(pending, projectId, q, categories, names)
            .Where(row => q.Selections is null || q.Selections.All(pair => pair.Value.Contains(LedgerOptions.Columns[pair.Key].Value(row))))
            .ToList();
        if (q.Sort == "date" && !q.Descending)
            waiting = waiting.OrderBy(e => e.TestDate).ThenBy(e => e.CreatedAt).ToList();
        else
            waiting = waiting.OrderByDescending(e => e.TestDate).ThenByDescending(e => e.CreatedAt).ToList();
        if (options is not null)
            options.Values.UnionWith(waiting.Select(LedgerOptions.Columns[options.Key].Value));
        var skip = (q.Page - 1) * q.PageSize;
        var fromWaiting = waiting.Skip(skip).Take(q.PageSize).ToList();
        started = Stopwatch.GetTimestamp();
        var (rows, total) = index.Query(projectId, q, categories, Math.Max(0, skip - waiting.Count), q.PageSize - fromWaiting.Count, names, options);

        onTiming?.Invoke(refreshMs, Stopwatch.GetElapsedTime(started).TotalMilliseconds);
        var items = fromWaiting
            .Concat(rows.Select(e => View(e, projectId, names, pending)))
            .ToList();
        return new ExperimentList(items, !online, total + waiting.Count, q.Page, q.PageSize);
    }

    public async Task<ExperimentView> GetAsync(Account account, string projectId, string id)
    {
        using var inUse = cache.Use(projectId);
        var names = await MemberNamesAsync();
        await RefreshIndexAsync(projectId);
        var pending = PendingOperations(account.Id, projectId);
        if (index.Find(projectId, id) is { } published)
        {
            return View(published, projectId, names, pending);
        }
        return PendingCreates(pending, projectId, new ExperimentQuery(null, null, null, null, null, null, null, 1, 1), null, names).FirstOrDefault(e => e.Id == id)
            ?? throw new ExperimentException(ErrorCodes.NotFound, "The test does not exist.");
    }

    // Registers one entry. An empty `categoryId` registers directly in the project: no category or named test is needed,
    // and the entry always starts pending. The submitting member and the time of publishing are fixed by the receipt.
    public async Task<ExperimentView> RegisterAsync(
        Account account, TeamStatus me, string projectId, string opId, string? categoryId, ExperimentFields input, string? testId = null)
    {
        categoryId ??= "";
        if (testId is not null && categoryId.Length > 0)
        {
            var test = await RequireTestForCategoryAsync(projectId, categoryId, testId);
            input = input with { Name = test.Name };
        }
        else
        {
            testId = null;
        }
        var fields = Check(input);
        if (categoryId.Length > 0) await RequireOpenCategoryAsync(projectId, categoryId);
        else await RequireOpenProjectAsync(projectId);
        var id = Guid.ParseExact(opId, "N").ToString("D");
        var payload = new CreateExperiment(id, categoryId, me.MemberId!, null, fields, testId);
        await SaveAndSyncAsync(account, me, projectId, opId, ExperimentActions.Create, id, 0, payload);
        return await GetAsync(account, projectId, id);
    }

    public async Task<ExperimentView> UpdateAsync(
        Account account, TeamStatus me, string projectId, string id, string opId, int baseVersion, ExperimentFields input)
    {
        var fields = Check(input);
        if (CorrectWaiting(account, projectId, id, fields))
        {
            return await GetAsync(account, projectId, id);
        }
        var current = await RequirePublishedAsync(account, projectId, id);
        RequireEditor(me, current, judgeOnly: false);
        // Version 0 is a registration that was still waiting; if it was published while the correction was being made,
        // the correction targets only its initial published version, preserving any intervening colleague edit.
        if (baseVersion == 0 && current.RegisteredBy == me.MemberId) baseVersion = 1;
        baseVersion = AfterQueued(account, projectId, id, baseVersion, current.Version);
        await SaveAndSyncAsync(account, me, projectId, opId, ExperimentActions.Update, id, baseVersion, new UpdateExperiment(id, baseVersion, fields));
        return await GetAsync(account, projectId, id);
    }

    // A registration that is still queued on this computer is corrected in place: the same operation (and so the same
    // record ID) is published once, with the corrected values, instead of a registration followed by an edit.
    private bool CorrectWaiting(Account account, string projectId, string id, ExperimentFields fields)
    {
        var waiting = PendingOperations(account.Id, projectId).FirstOrDefault(o => o.Action == ExperimentActions.Create && o.TargetId == id);
        if (waiting is null) return false;
        var created = JsonSerializer.Deserialize<CreateExperiment>(waiting.Payload, Json)!;
        var payload = ChangeStore.Serialize(created with { Fields = created.TestId is null ? fields : fields with { Name = created.Fields.Name } });
        return outbox.Revise(account.Id, waiting.OpId, id, payload);
    }

    public async Task<ExperimentView> SetValidityAsync(
        Account account, TeamStatus me, string projectId, string id, string opId, int baseVersion, string validity)
    {
        if (!Validities.IsKnown(validity))
        {
            throw new ExperimentException(ErrorCodes.FieldInvalid, "Unknown validity.", "validity");
        }
        var current = await RequirePublishedAsync(account, projectId, id);
        RequireEditor(me, current, judgeOnly: true);
        baseVersion = AfterQueued(account, projectId, id, baseVersion, current.Version);
        await SaveAndSyncAsync(account, me, projectId, opId, ExperimentActions.Validity, id, baseVersion, new SetValidity(id, baseVersion, validity));
        return await GetAsync(account, projectId, id);
    }

    // Changes queued on this computer publish in order and each adds one version, so a further change made against the version the
    // person sees builds on them instead of conflicting with its own earlier work.
    private int AfterQueued(Account account, string projectId, string id, int baseVersion, int publishedVersion) =>
        baseVersion == publishedVersion
            ? baseVersion + PendingOperations(account.Id, projectId).Count(o => o.TargetId == id && o.Action != ExperimentActions.Create && o.Status != OutboxStatus.Conflict)
            : baseVersion;

    private async Task<ExperimentView> RequirePublishedAsync(Account account, string projectId, string id)
    {
        var current = await GetAsync(account, projectId, id);
        return current.SyncState == "synced" || current.Version > 0
            ? current
            : throw new ExperimentException(ErrorCodes.VersionConflict, "This test is still waiting to sync.");
    }

    // Any approved member may correct the basic fields; the submitter and the validity never change through an edit.
    // Only the member who submitted the record may judge it.
    private static void RequireEditor(TeamStatus me, ExperimentView e, bool judgeOnly)
    {
        if (judgeOnly && me.MemberId != e.RegisteredBy)
        {
            throw new ExperimentException(ErrorCodes.Forbidden, "Only the member who submitted the record can judge its validity.");
        }
    }

    // The published events of one record, oldest first. A record that is only queued locally has none yet.
    public async Task<List<ExperimentHistoryEntry>> HistoryAsync(Account account, string projectId, string id)
    {
        await GetAsync(account, projectId, id);
        var names = await MemberNamesAsync();
        List<HistoryEvent> events;
        try
        {
            var replayer = catalog.Project(Shared(), projectId);
            await replayer.RefreshAsync();
            events = replayer.Read(s => s.Experiments.GetValueOrDefault(id)?.History.ToList()) ?? [];
        }
        catch (SharedFolderException)
        {
            events = [];
        }
        return events.Select(h => new ExperimentHistoryEntry(h.Seq, h.At, h.ActorId, NameOf(names, h.ActorId), h.Kind,
            h.Changes.Select(c => c.Field == "executorId" ? c with { Before = NameOrNull(names, c.Before), After = NameOrNull(names, c.After) } : c).ToList())).ToList();
    }

    private static string? NameOrNull(Dictionary<string, string> names, string? memberId) => memberId is null ? null : NameOf(names, memberId);

    private static ExperimentFields Check(ExperimentFields input)
    {
        var fields = ExperimentRules.Normalize(input);
        if (ExperimentRules.FirstInvalidField(fields) is { } bad)
        {
            throw new ExperimentException(ErrorCodes.FieldInvalid, "A field is not valid.", bad);
        }
        return fields;
    }

    // Saves the draft and its operation in one transaction, then tries to publish right away.
    private async Task SaveAndSyncAsync(Account account, TeamStatus me, string projectId, string opId, string action, string targetId, int baseVersion, object payload)
    {
        Enqueue(account, me, projectId, opId, action, targetId, baseVersion, payload, outbox.List(account.Id).Select(o => o.OpId).ToHashSet());
        await TryPublishAsync();

        var saved = outbox.List(account.Id).First(o => o.OpId == opId);
        if (saved.Status == OutboxStatus.Conflict)
        {
            throw new ExperimentException(saved.LastErrorCode ?? ErrorCodes.VersionConflict, "The change could not be published.");
        }
    }

    // Saves the draft and its operation in one transaction; `known` holds the operation IDs already queued, so repeating a request adds nothing.
    private bool Enqueue(Account account, TeamStatus me, string projectId, string opId, string action, string targetId, int baseVersion, object payload, ISet<string> known)
    {
        if (!known.Add(opId))
        {
            return false;
        }
        var json = ChangeStore.Serialize(payload);
        var operation = new OutboxOperation(
            opId, account.Id, me.MemberId, projectId, action, targetId, baseVersion, json, OutboxStatus.Pending, 0, null, null, time.GetUtcNow());
        var draft = action == ExperimentActions.Create ? new Draft(Guid.NewGuid().ToString("D"), account.Id, targetId, "experiment", json) : null;
        outbox.Enqueue(draft, operation);
        return true;
    }

    private async Task TryPublishAsync()
    {
        try
        {
            await engine.RunAsync();
        }
        catch (Exception e) when (e is not OperationCanceledException)
        {
            // The change stays queued and is retried; the caller sees it as waiting to sync.
        }
    }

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
        var hash = System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes($"{batch:N}:{row}"));
        return new Guid(hash.AsSpan(0, 16)).ToString("N");
    }

    private async Task<TestDefinition> RequireTestForCategoryAsync(string projectId, string categoryId, string testId)
    {
        var test = await catalog.RequireTestAsync(projectId, testId);
        return test.CategoryId == categoryId ? test
            : throw new ExperimentException(ErrorCodes.FieldInvalid, "The test belongs to a different category.", "categoryId");
    }

    // Checked up front only while the shared drive answers; a queued entry is checked again when it is published.
    private async Task RequireOpenProjectAsync(string projectId)
    {
        try
        {
            await catalog.RequireOpenProjectAsync(Shared(), projectId);
        }
        catch (SharedFolderException e) when (e.Code != ErrorCodes.UnsupportedFormat)
        {
            catalog.RequireNotKnownRecycled(projectId);
        }
    }

    // Checked up front only while the shared drive answers; a queued row is checked again when it is published.
    private async Task RequireOpenCategoryAsync(string projectId, string categoryId)
    {
        try
        {
            var shared = Shared();
            await catalog.RequireOpenProjectAsync(shared, projectId);
            var replayer = catalog.Project(shared, projectId);
            await replayer.RefreshAsync();
            replayer.Read(s => s.RequireOpenCategory(categoryId));
        }
        catch (SharedFolderException e) when (e.Code != ErrorCodes.UnsupportedFormat)
        {
            catalog.RequireNotKnownRecycled(projectId);
        }
    }

    private async Task<HashSet<string>?> ActiveMembersAsync()
    {
        try
        {
            return (await team.ListMembersAsync()).Members.Where(m => m.Enabled).Select(m => m.MemberId).ToHashSet();
        }
        catch (Exception e) when (e is TeamException or SharedFolderException)
        {
            return null;
        }
    }
    private List<OutboxOperation> PendingOperations(string accountId, string projectId) =>
        outbox.List(accountId, OutboxStatus.Pending, OutboxStatus.Blocked, OutboxStatus.Conflict)
            .Where(o => o.Scope == projectId && o.Action.StartsWith("experiment.", StringComparison.Ordinal))
            .ToList();

    private static IEnumerable<ExperimentView> PendingCreates(
        List<OutboxOperation> pending, string projectId, ExperimentQuery q, IReadOnlyCollection<string>? categories, Dictionary<string, string> names)
    {
        foreach (var operation in pending.Where(o => o.Action == ExperimentActions.Create))
        {
            var c = JsonSerializer.Deserialize<CreateExperiment>(operation.Payload, Json)!;
            var f = c.Fields;
            if (!q.Matches(c.Id, c.RegisteredBy, c.CategoryId, f, c.Validity ?? Validities.Pending, categories)) continue;
            yield return new ExperimentView(
                c.Id, projectId, c.CategoryId, f.Name, f.TestDate, f.Vin, f.VehicleModel, f.ExecutorId, NameOf(names, f.ExecutorId),
                c.RegisteredBy, NameOf(names, c.RegisteredBy), operation.CreatedAt, operation.CreatedAt, c.Validity ?? Validities.Pending,
                f.BatteryConfig, f.Comment, f.Dataset, f.LegacyUrl, 0, operation.Status, operation.LastErrorCode, TestId: TestIdOf(c.CategoryId, f.Name));
        }
    }

    // A published record as this computer sees it: changes still queued here are shown applied (the user's own work is not
    // hidden) and the state says whether they wait, are blocked by approval, or were set aside and need attention.
    private static ExperimentView View(Experiment e, string projectId, Dictionary<string, string> names, List<OutboxOperation> pending)
    {
        var view = new ExperimentView(
            e.Id, projectId, e.CategoryId, e.Name, e.TestDate, e.Vin, e.VehicleModel, e.ExecutorId, NameOf(names, e.ExecutorId),
            e.RegisteredBy, NameOf(names, e.RegisteredBy), e.CreatedAt, e.UpdatedAt, e.Validity, e.BatteryConfig, e.Comment, e.Dataset,
            e.LegacyUrl, e.Version, "synced", null, e.AttachmentCount, TestIdOf(e.CategoryId, e.Name));
        foreach (var operation in pending.Where(o => o.TargetId == e.Id && o.Action != ExperimentActions.Create))
        {
            if (operation.Status == OutboxStatus.Conflict)
            {
                return view with { SyncState = OutboxStatus.Conflict, SyncError = operation.LastErrorCode };
            }
            view = operation.Action == ExperimentActions.Update
                ? ApplyFields(view, JsonSerializer.Deserialize<UpdateExperiment>(operation.Payload, Json)!.Fields, names)
                : view with { Validity = JsonSerializer.Deserialize<SetValidity>(operation.Payload, Json)!.Validity };
            if (view.SyncState != OutboxStatus.Blocked)
            {
                view = view with { SyncState = operation.Status, SyncError = operation.LastErrorCode };
            }
        }
        return view;
    }

    private static ExperimentView ApplyFields(ExperimentView view, ExperimentFields f, Dictionary<string, string> names) => view with
    {
        Name = f.Name, TestDate = f.TestDate, Vin = f.Vin, VehicleModel = f.VehicleModel, ExecutorId = f.ExecutorId,
        ExecutorName = NameOf(names, f.ExecutorId), BatteryConfig = f.BatteryConfig, Comment = f.Comment, Dataset = f.Dataset, LegacyUrl = f.LegacyUrl,
    };
    private static string? TestIdOf(string categoryId, string name) => categoryId.Length == 0 ? null : TestDefinition.For(categoryId, name).Id;

    private static string NameOf(Dictionary<string, string> names, string memberId) => names.GetValueOrDefault(memberId, memberId);

    private async Task<Dictionary<string, string>> MemberNamesAsync()
    {
        try
        {
            return (await team.ListMembersAsync()).Members.ToDictionary(m => m.MemberId, m => m.DisplayName);
        }
        catch (Exception e) when (e is TeamException or SharedFolderException)
        {
            return [];
        }
    }
}
