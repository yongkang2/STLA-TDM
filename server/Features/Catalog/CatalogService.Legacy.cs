using System.Text.Json;
using StlaTdm.Api.Features.Experiments;
using StlaTdm.Api.Features.Sync;
using StlaTdm.Api.Storage.SharedFolder;

namespace StlaTdm.Api.Features.Catalog;

// Retained category and named-test compatibility for historical records, links, and replay.
public sealed partial class CatalogService
{
    public async Task<NodeView> CreateCategoryAsync(string opId, string projectId, string? parentId, string name, string actor)
    {
        var shared = Shared();
        var project = await RequireOpenProjectAsync(shared, projectId);
        var replayer = Project(shared, projectId);
        await replayer.RefreshAsync();
        var id = Guid.ParseExact(opId, "N").ToString("D");
        if (replayer.Read(s => s.Categories.TryGetValue(id, out _)))
        {
            return replayer.Read(s => CatalogReducers.View(s.Categories[id]));
        }
        replayer.Read(s =>
        {
            RequireSubcategoryParent(s, parentId);
            return true;
        });
        var dir = replayer.Read(s => UniqueDirectory(s.Categories.Values.Where(c => c.ParentId == parentId).Select(c => c.DirectoryName), name, id));
        await PublishProjectAsync(shared, projectId, replayer, CatalogActions.CategoryCreate, opId, id, new CreatePayload(id, parentId, name, dir), actor, s =>
        {
            RequireSubcategoryParent(s, parentId);
            RequireUniqueName(s.Categories.Values, name, null, parentId);
            RequireUniqueDirectory(s.Categories.Values.Where(c => c.ParentId == parentId), dir, null);
        }, () => Directory.CreateDirectory(CategoryPath(shared, project, replayer, parentId, dir)));
        await replayer.RefreshAsync();
        return replayer.Read(s => CatalogReducers.View(s.Categories[id]));
    }

    private static void RequireSubcategoryParent(ProjectScopeState state, string? parentId)
    {
        if (parentId is null) return;
        var parent = state.Categories.GetValueOrDefault(parentId)
            ?? throw new CommitConflictException(ErrorCodes.NotFound, "The parent category does not exist.");
        if (parent.Archived) throw new CommitConflictException(ErrorCodes.Archived, "The parent category is archived.");
        if (parent.ParentId is not null) throw new CommitConflictException(ErrorCodes.CategoryDepth, "A project has at most two category levels.");
        if (state.HasTests(parent.Id))
            throw new CommitConflictException(ErrorCodes.CategoryHasTests, "A category with tests cannot have subcategories.");
    }

    public async Task<TestDefinition> CreateTestAsync(string opId, string projectId, string categoryId, string name, string actor)
    {
        var shared = Shared();
        await RequireOpenProjectAsync(shared, projectId);
        var replayer = Project(shared, projectId);
        await replayer.RefreshAsync();
        var test = TestDefinition.For(categoryId, name);
        await PublishProjectAsync(shared, projectId, replayer, CatalogActions.TestCreate, opId, test.Id, test, actor, state =>
        {
            state.RequireOpenCategory(categoryId);
            if (state.FindTest(test.Id) is not null)
                throw new CommitConflictException(ErrorCodes.NameConflict, "A test with that name already exists in the category.");
        }, null);
        return test;
    }

    public async Task<TestDefinition> RequireTestAsync(string projectId, string testId, bool refresh = true, string? draftAccountId = null)
    {
        try
        {
            var shared = Shared();
            if (refresh) await RequireProjectAsync(shared, projectId);
            var replayer = Project(shared, projectId);
            if (refresh) await replayer.RefreshAsync();
            if (replayer.Read(state => state.FindTest(testId)) is { } test) return test;
        }
        catch (SharedFolderException e) when (e.Code != ErrorCodes.UnsupportedFormat)
        {
            // A previously loaded test remains available for offline registration.
            RequireNotKnownRecycled(projectId);
        }
        var cached = LoadCache()?.Projects.FirstOrDefault(project => project.Id == projectId);
        var tests = cached is null ? [] : cached.Tests ?? LegacyCachedTests(projectId);
        return tests.FirstOrDefault(test => test.Id == testId)
            ?? (draftAccountId is null ? null : PendingTests(draftAccountId)
                .Where(item => item.ProjectId == projectId).Select(item => item.Test).FirstOrDefault(test => test.Id == testId))
            ?? throw new CommitConflictException(ErrorCodes.NotFound, "The test does not exist.");
    }

    private IEnumerable<(string ProjectId, TestDefinition Test)> PendingTests(string accountId)
    {
        foreach (var operation in outbox.List(accountId, OutboxStatus.Pending, OutboxStatus.Blocked, OutboxStatus.Conflict))
        {
            if (operation.Action != ExperimentActions.Create) continue;
            var draft = JsonSerializer.Deserialize<CreateExperiment>(operation.Payload, Json)!;
            if (draft.CategoryId.Length == 0) continue;
            yield return (operation.Scope, TestDefinition.For(draft.CategoryId, draft.Fields.Name) with { PendingOnly = true });
        }
    }

    private List<TestDefinition> LegacyCachedTests(string projectId)
    {
        using var connection = database.OpenConnection();
        using var command = connection.CreateCommand();
        command.CommandText = "SELECT DISTINCT category_id, name FROM experiment_index WHERE project_id = $p";
        command.Parameters.AddWithValue("$p", projectId);
        using var rows = command.ExecuteReader();
        var tests = new List<TestDefinition>();
        while (rows.Read()) tests.Add(TestDefinition.For(rows.GetString(0), rows.GetString(1)));
        return tests.DistinctBy(test => test.Id).ToList();
    }

    public async Task ChangeCategoryAsync(string opId, string projectId, string categoryId, string? name, bool? archived, int baseVersion, string actor)
    {
        var shared = Shared();
        await RequireProjectAsync(shared, projectId);
        var replayer = Project(shared, projectId);
        await replayer.RefreshAsync();
        var action = archived is not null && name is null ? CatalogActions.CategoryArchive : CatalogActions.CategoryRename;
        await PublishProjectAsync(shared, projectId, replayer, action, opId, categoryId, new ChangePayload(categoryId, name, archived, baseVersion), actor, s =>
        {
            var node = RequireNode(s.Categories, categoryId, baseVersion);
            if (name is not null) RequireUniqueName(s.Categories.Values, name, node.Id, node.ParentId);
        }, null);
    }
}
