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
    string? BatteryConfig, string? Comment, string? Dataset, string? LegacyUrl, int Version, string SyncState, string? SyncError, int AttachmentCount = 0);

public sealed record ExperimentList(List<ExperimentView> Items, bool Stale, int Total, int Page, int PageSize);

public sealed class ExperimentException(string code, string message, string? field = null) : Exception(message)
{
    public string Code { get; } = code;
    public string? Field { get; } = field;
}

// Registering and editing tests. Every change is saved locally first (so it survives being offline) and then
// published to the shared drive by the sync engine; reads come from the replayed project log.
public sealed class ExperimentService(
    CatalogService catalog, TeamService team, OutboxStore outbox, SyncEngine engine, WorkspaceStore workspace, TimeProvider time,
    ExperimentIndex index)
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
            var replayer = catalog.Project(Shared(), projectId);
            await replayer.RefreshAsync();
            var cursor = index.Cursor(projectId);
            var applied = replayer.Applied;
            if (applied > cursor)
            {
                index.Apply(projectId, applied, replayer.Read(s => s.Experiments.Values.Where(e => e.LastSeq > cursor).ToList()));
            }
            return true;
        }
        catch (SharedFolderException)
        {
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

    public async Task<ExperimentList> ListAsync(Account account, string projectId, ExperimentQuery input)
    {
        var q = input.Normalized();
        var names = await MemberNamesAsync();
        var pending = PendingOperations(account.Id, projectId);
        var online = await RefreshIndexAsync(projectId);
        var categories = Subtree(projectId, q.CategoryId);

        var waiting = PendingCreates(pending, projectId, q, categories, names).OrderByDescending(e => e.TestDate).ThenByDescending(e => e.CreatedAt).ToList();
        var skip = (q.Page - 1) * q.PageSize;
        var fromWaiting = waiting.Skip(skip).Take(q.PageSize).ToList();
        var (rows, total) = index.Query(projectId, q, categories, Math.Max(0, skip - waiting.Count), q.PageSize - fromWaiting.Count);

        var items = fromWaiting
            .Concat(rows.Select(e => View(e, projectId, names, pending.Any(o => o.TargetId == e.Id && o.Action != ExperimentActions.Create) ? OutboxStatus.Pending : "synced", null)))
            .ToList();
        return new ExperimentList(items, !online, total + waiting.Count, q.Page, q.PageSize);
    }

    public async Task<ExperimentView> GetAsync(Account account, string projectId, string id)
    {
        var names = await MemberNamesAsync();
        await RefreshIndexAsync(projectId);
        var pending = PendingOperations(account.Id, projectId);
        if (index.Find(projectId, id) is { } published)
        {
            return View(published, projectId, names, pending.Any(o => o.TargetId == id && o.Action != ExperimentActions.Create) ? OutboxStatus.Pending : "synced", null);
        }
        return PendingCreates(pending, projectId, new ExperimentQuery(null, null, null, null, null, null, null, 1, 1), null, names).FirstOrDefault(e => e.Id == id)
            ?? throw new ExperimentException(ErrorCodes.NotFound, "The test does not exist.");
    }

    public async Task<ExperimentView> RegisterAsync(
        Account account, TeamStatus me, string projectId, string opId, string categoryId, string? validity, ExperimentFields input)
    {
        var fields = Check(input);
        if (validity is not null && !Validities.IsKnown(validity))
        {
            throw new ExperimentException(ErrorCodes.FieldInvalid, "Unknown validity.", "validity");
        }
        var id = Guid.ParseExact(opId, "N").ToString("D");
        var payload = new CreateExperiment(id, categoryId, me.MemberId!, validity, fields);
        await SaveAndSyncAsync(account, me, projectId, opId, ExperimentActions.Create, id, 0, payload);
        return await GetAsync(account, projectId, id);
    }

    public async Task<ExperimentView> UpdateAsync(
        Account account, TeamStatus me, string projectId, string id, string opId, int baseVersion, ExperimentFields input)
    {
        var fields = Check(input);
        var current = await RequirePublishedAsync(account, projectId, id);
        RequireEditor(me, current, judgeOnly: false);
        await SaveAndSyncAsync(account, me, projectId, opId, ExperimentActions.Update, id, baseVersion, new UpdateExperiment(id, baseVersion, fields));
        return await GetAsync(account, projectId, id);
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
        await SaveAndSyncAsync(account, me, projectId, opId, ExperimentActions.Validity, id, baseVersion, new SetValidity(id, baseVersion, validity));
        return await GetAsync(account, projectId, id);
    }

    private async Task<ExperimentView> RequirePublishedAsync(Account account, string projectId, string id)
    {
        var current = await GetAsync(account, projectId, id);
        return current.SyncState == "synced" || current.Version > 0
            ? current
            : throw new ExperimentException(ErrorCodes.VersionConflict, "This test is still waiting to sync.");
    }

    private static void RequireEditor(TeamStatus me, ExperimentView e, bool judgeOnly)
    {
        var admin = me.Role == Roles.Admin;
        var allowed = judgeOnly ? admin || me.MemberId == e.ExecutorId : admin || me.MemberId == e.RegisteredBy || me.MemberId == e.ExecutorId;
        if (!allowed)
        {
            throw new ExperimentException(ErrorCodes.Forbidden, "You cannot change this test.");
        }
    }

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
        var json = ChangeStore.Serialize(payload);
        var operation = new OutboxOperation(
            opId, account.Id, me.MemberId, projectId, action, targetId, baseVersion, json, OutboxStatus.Pending, 0, null, null, time.GetUtcNow());
        if (outbox.List(account.Id).All(o => o.OpId != opId))
        {
            var draft = action == ExperimentActions.Create ? new Draft(Guid.NewGuid().ToString("D"), account.Id, targetId, "experiment", json) : null;
            outbox.Enqueue(draft, operation);
        }
        try
        {
            await engine.RunAsync();
        }
        catch (Exception e) when (e is not OperationCanceledException)
        {
            // The change stays queued and is retried; the caller sees it as waiting to sync.
        }

        var saved = outbox.List(account.Id).First(o => o.OpId == opId);
        if (saved.Status == OutboxStatus.Conflict)
        {
            throw new ExperimentException(saved.LastErrorCode ?? ErrorCodes.VersionConflict, "The change could not be published.");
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
            if (!q.Matches(c.CategoryId, f, c.Validity ?? Validities.Pending, categories)) continue;
            yield return new ExperimentView(
                c.Id, projectId, c.CategoryId, f.Name, f.TestDate, f.Vin, f.VehicleModel, f.ExecutorId, NameOf(names, f.ExecutorId),
                c.RegisteredBy, NameOf(names, c.RegisteredBy), operation.CreatedAt, operation.CreatedAt, c.Validity ?? Validities.Pending,
                f.BatteryConfig, f.Comment, f.Dataset, f.LegacyUrl, 0, operation.Status, operation.LastErrorCode);
        }
    }

    private static ExperimentView View(Experiment e, string projectId, Dictionary<string, string> names, string syncState, string? error) => new(
        e.Id, projectId, e.CategoryId, e.Name, e.TestDate, e.Vin, e.VehicleModel, e.ExecutorId, NameOf(names, e.ExecutorId),
        e.RegisteredBy, NameOf(names, e.RegisteredBy), e.CreatedAt, e.UpdatedAt, e.Validity, e.BatteryConfig, e.Comment, e.Dataset,
        e.LegacyUrl, e.Version, syncState, error, e.AttachmentCount);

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
