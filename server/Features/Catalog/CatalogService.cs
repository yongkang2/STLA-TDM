using System.Collections.Concurrent;
using System.Text.Json;
using StlaTdm.Api.Features.Experiments;
using StlaTdm.Api.Features.Sync;
using StlaTdm.Api.Features.Workspace;
using StlaTdm.Api.Storage.SharedFolder;
using StlaTdm.Api.Storage.Sqlite;

namespace StlaTdm.Api.Features.Catalog;

// Vehicles (projects), test categories, and resource folders. Every change is published to the shared
// drive; reads replay the logs incrementally and fall back to the last copy when the drive is away.
public sealed class CatalogService(WorkspaceStore workspace, StateDatabase database, TimeProvider time, OutboxStore outbox)
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    private readonly ConcurrentDictionary<string, ScopeReplayer<CatalogState>> _catalogs = new();
    private readonly ConcurrentDictionary<string, ScopeReplayer<ProjectScopeState>> _projects = new();

    private string Shared() =>
        workspace.Get()?.SharedPath ?? throw new SharedFolderException(ErrorCodes.SharedDisconnected, "No shared folder is configured.");

    private ScopeReplayer<CatalogState> Catalog(string shared)
    {
        var dir = CommitLog.CatalogDirectory(shared);
        return _catalogs.GetOrAdd(dir, d => new ScopeReplayer<CatalogState>(d, () => new CatalogState(), CatalogReducers.ApplyCatalog, shared));
    }

    public ScopeReplayer<ProjectScopeState> Project(string shared, string projectId)
    {
        var dir = CommitLog.ProjectDirectory(shared, projectId);
        return _projects.GetOrAdd(dir, d => new ScopeReplayer<ProjectScopeState>(d, () => new ProjectScopeState(),
            CatalogReducers.ApplyProject, shared, snapshotFormat: ProjectScopeState.SnapshotFormat));
    }

    public async Task<CatalogView> GetForAccountAsync(string accountId)
    {
        var catalog = await GetAsync();
        var pending = PendingTests(accountId).ToLookup(item => item.ProjectId, item => item.Test);
        if (pending.Count == 0) return catalog;
        return catalog with
        {
            Projects = catalog.Projects.Select(project => project with
            {
                Tests = (project.Tests ?? []).Concat(pending[project.Id].Where(test => project.Categories.Any(category => category.Id == test.CategoryId)))
                    .DistinctBy(test => test.Id).OrderBy(test => test.Name, StringComparer.CurrentCultureIgnoreCase).ToList(),
            }).ToList(),
        };
    }

    public async Task<CatalogView> GetAsync()
    {
        try
        {
            var shared = Shared();
            var catalogState = await Catalog(shared).RefreshAsync();
            _ = catalogState;
            var ids = Catalog(shared).Read(s => s.Projects.Keys.ToList());
            var projects = new List<ProjectView>();
            foreach (var id in ids)
            {
                var replayer = Project(shared, id);
                await replayer.RefreshAsync();
                var node = Catalog(shared).Read(s => s.Projects[id]);
                projects.Add(replayer.Read(s => new ProjectView(
                    node.Id, node.Name, node.DirectoryName, node.Archived, node.Version,
                    s.Categories.Values.Select(CatalogReducers.View).ToList(),
                    s.Folders.Values.Select(CatalogReducers.View).ToList(),
                    s.TestDefinitions().OrderBy(test => test.Name, StringComparer.CurrentCultureIgnoreCase).ToList(),
                    RecordCount: s.Experiments.Count, FileCount: s.Uploads.Values.Count(u => !u.Withdrawn),
                    UpdatedAt: s.Experiments.Values.Select(e => (DateTimeOffset?)e.UpdatedAt)
                        .Concat(s.Uploads.Values.Select(u => (DateTimeOffset?)u.UploadedAt)).Max(),
                    TestDataFolderId: TestDataFolder.Id(id))));
            }
            _ = catalogState;
            var view = new CatalogView(projects.OrderBy(p => p.Name, StringComparer.CurrentCultureIgnoreCase).ToList(), false);
            SaveCache(view);
            return view;
        }
        catch (SharedFolderException) when (LoadCache() is { } cached)
        {
            return cached with
            {
                Stale = true, Projects = cached.Projects.Select(project => project.Tests is null
                    ? project with { Tests = LegacyCachedTests(project.Id) }
                    : project).ToList(),
            };
        }
    }

    public async Task<ProjectView> CreateProjectAsync(string opId, string name, string actor)
    {
        var shared = Shared();
        var catalog = Catalog(shared);
        await catalog.RefreshAsync();
        var id = Guid.ParseExact(opId, "N").ToString("D");
        if (catalog.Read(s => s.Projects.ContainsKey(id)))
        {
            await EnsureTestDataFolderAsync(id, actor);
            return (await GetAsync()).Projects.First(p => p.Id == id);
        }
        var dir = catalog.Read(s => UniqueDirectory(s.Projects.Values.Select(p => p.DirectoryName), name, id));
        var payload = new CreatePayload(id, null, name, dir);
        await PublishAsync(catalog, CatalogActions.ProjectCreate, opId, id, payload, actor, s =>
        {
            RequireUniqueName(s.Projects.Values, name, null, null);
            RequireUniqueDirectory(s.Projects.Values, dir, null);
        }, () =>
        {
            Directory.CreateDirectory(Path.Combine(shared, dir, "tests"));
            Directory.CreateDirectory(Path.Combine(shared, dir, "resources"));
        });
        await EnsureTestDataFolderAsync(id, actor);
        return (await GetAsync()).Projects.First(p => p.Id == id);
    }

    public async Task<NodeView> EnsureTestDataFolderAsync(string projectId, string actor)
    {
        var replayer = Project(Shared(), projectId);
        await replayer.RefreshAsync();
        var id = TestDataFolder.Id(projectId);
        if (replayer.Read(s => s.Folders.GetValueOrDefault(id)) is { } existing)
            return CatalogReducers.View(existing);
        // The fixed English default makes the published payload identical across locales and clients.
        return await CreateFolderAsync(TestDataFolder.OperationId(projectId), projectId, null, "Test data", actor);
    }

    public async Task ChangeProjectAsync(string opId, string id, string? name, bool? archived, int baseVersion, string actor)
    {
        var shared = Shared();
        var catalog = Catalog(shared);
        await catalog.RefreshAsync();
        var action = archived is not null && name is null ? CatalogActions.ProjectArchive : CatalogActions.ProjectRename;
        await PublishAsync(catalog, action, opId, id, new ChangePayload(id, name, archived, baseVersion), actor, s =>
        {
            var node = RequireNode(s.Projects, id, baseVersion);
            if (name is not null) RequireUniqueName(s.Projects.Values, name, node.Id, null);
        }, null);
    }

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
        await PublishAsync(replayer, CatalogActions.CategoryCreate, opId, id, new CreatePayload(id, parentId, name, dir), actor, s =>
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
        await PublishAsync(replayer, CatalogActions.TestCreate, opId, test.Id, test, actor, state =>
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
            var replayer = Project(Shared(), projectId);
            if (refresh) await replayer.RefreshAsync();
            if (replayer.Read(state => state.FindTest(testId)) is { } test) return test;
        }
        catch (SharedFolderException)
        {
            // A previously loaded test remains available for offline registration.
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
        var replayer = Project(shared, projectId);
        await replayer.RefreshAsync();
        var action = archived is not null && name is null ? CatalogActions.CategoryArchive : CatalogActions.CategoryRename;
        await PublishAsync(replayer, action, opId, categoryId, new ChangePayload(categoryId, name, archived, baseVersion), actor, s =>
        {
            var node = RequireNode(s.Categories, categoryId, baseVersion);
            if (name is not null) RequireUniqueName(s.Categories.Values, name, node.Id, node.ParentId);
        }, null);
    }

    public async Task<NodeView> CreateFolderAsync(string opId, string projectId, string? parentId, string name, string actor)
    {
        var shared = Shared();
        var project = await RequireOpenProjectAsync(shared, projectId);
        var replayer = Project(shared, projectId);
        await replayer.RefreshAsync();
        var id = Guid.ParseExact(opId, "N").ToString("D");
        if (id == TestDataFolder.Id(projectId) && parentId is not null)
            throw new CommitConflictException(ErrorCodes.InvalidTarget, "The Test data folder must be at the project root.");
        if (replayer.Read(s => s.Folders.TryGetValue(id, out _)))
        {
            return replayer.Read(s => CatalogReducers.View(s.Folders[id]));
        }
        if (parentId is not null) replayer.Read(s => s.RequireOpenFolder(parentId));
        var dir = replayer.Read(s => UniqueDirectory(s.Folders.Values.Select(f => f.DirectoryName), name, id));
        await PublishAsync(replayer, CatalogActions.FolderCreate, opId, id, new CreatePayload(id, parentId, name, dir), actor, s =>
        {
            if (parentId is not null) s.RequireOpenFolder(parentId);
            RequireUniqueName(s.Folders.Values, name, null, parentId);
            RequireUniqueDirectory(s.Folders.Values, dir, null);
        }, () => Directory.CreateDirectory(Path.Combine(shared, project.DirectoryName, "resources", dir)));
        await replayer.RefreshAsync();
        return replayer.Read(s => CatalogReducers.View(s.Folders[id]));
    }

    public async Task ChangeFolderAsync(string opId, string projectId, string folderId, string? name, bool? archived, int baseVersion, string actor)
    {
        if (folderId == TestDataFolder.Id(projectId) && archived is not null)
            throw new CommitConflictException(ErrorCodes.InvalidTarget, "The Test data folder cannot be archived.");
        var shared = Shared();
        if (name is not null && archived is null) await RequireOpenProjectAsync(shared, projectId);
        var replayer = Project(shared, projectId);
        await replayer.RefreshAsync();
        var action = archived is not null && name is null ? CatalogActions.FolderArchive : CatalogActions.FolderRename;
        await PublishAsync(replayer, action, opId, folderId, new ChangePayload(folderId, name, archived, baseVersion), actor, s =>
        {
            var node = RequireNode(s.Folders, folderId, baseVersion);
            if (name is not null && archived is null) s.RequireOpenFolder(folderId);
            if (name is not null) RequireUniqueName(s.Folders.Values, name, node.Id, node.ParentId);
        }, null);
    }

    public async Task<Node> RequireOpenProjectAsync(string shared, string projectId)
    {
        var project = await RequireProjectAsync(shared, projectId);
        return project.Archived ? throw new CommitConflictException(ErrorCodes.Archived, "That vehicle is archived.") : project;
    }

    // Reading and downloading stay possible for archived vehicles.
    public async Task<Node> RequireProjectAsync(string shared, string projectId)
    {
        var catalog = Catalog(shared);
        await catalog.RefreshAsync();
        return catalog.Read(s => s.Projects.GetValueOrDefault(projectId))
            ?? throw new CommitConflictException(ErrorCodes.NotFound, "That vehicle does not exist.");
    }

    internal static async Task PublishAsync<TState>(
        ScopeReplayer<TState> replayer, string action, string opId, string targetId, object payload, string actor,
        Action<TState> validate, Action? prepare)
    {
        var json = ChangeStore.Serialize(payload);
        var digest = await SharedIo.RunAsync(() =>
        {
            var written = replayer.Changes.Write(opId, json);
            prepare?.Invoke();
            return written;
        });
        await replayer.AppendAsync(opId, action, targetId, digest, actor, receipts =>
        {
            replayer.CatchUp(receipts);
            replayer.Read(state =>
            {
                validate(state);
                return true;
            });
        });
    }

    internal static Node RequireNode(Dictionary<string, Node> nodes, string id, int baseVersion)
    {
        var node = nodes.GetValueOrDefault(id) ?? throw new CommitConflictException(ErrorCodes.NotFound, "That item does not exist.");
        return node.Version == baseVersion
            ? node
            : throw new CommitConflictException(ErrorCodes.VersionConflict, "The item was changed by someone else.");
    }

    internal static void RequireUniqueName(IEnumerable<Node> siblings, string name, string? exceptId, string? parentId)
    {
        if (siblings.Any(n => n.Id != exceptId && n.ParentId == parentId && string.Equals(n.Name.Trim(), name.Trim(), StringComparison.OrdinalIgnoreCase)))
        {
            throw new CommitConflictException(ErrorCodes.NameConflict, "A sibling with that name already exists.");
        }
    }

    private static void RequireUniqueDirectory(IEnumerable<Node> siblings, string directory, string? exceptId)
    {
        if (siblings.Any(n => n.Id != exceptId && string.Equals(n.DirectoryName, directory, StringComparison.OrdinalIgnoreCase)))
        {
            throw new CommitConflictException(ErrorCodes.NameConflict, "A sibling already uses that directory.");
        }
    }

    // The directory takes the display name; if an earlier item (possibly renamed since) holds it, a stable suffix is added.
    private static string UniqueDirectory(IEnumerable<string> taken, string name, string id)
    {
        var existing = taken.ToHashSet(StringComparer.OrdinalIgnoreCase);
        return existing.Contains(name) ? $"{name}~{id[..8]}" : name;
    }

    private static string CategoryPath(string shared, Node project, ScopeReplayer<ProjectScopeState> replayer, string? parentId, string dir)
    {
        var chain = new List<string>();
        for (var current = parentId; current is not null;)
        {
            var node = replayer.Read(s => s.Categories[current]);
            chain.Insert(0, node.DirectoryName);
            current = node.ParentId;
        }
        return Path.Combine([shared, project.DirectoryName, "tests", .. chain, dir]);
    }

    private void SaveCache(CatalogView view)
    {
        using var connection = database.OpenConnection();
        using var command = connection.CreateCommand();
        command.CommandText = """
            INSERT INTO catalog_cache (id, json, saved_at) VALUES (1, $json, $at)
            ON CONFLICT(id) DO UPDATE SET json = excluded.json, saved_at = excluded.saved_at
            """;
        command.Parameters.AddWithValue("$json", JsonSerializer.Serialize(view, Json));
        command.Parameters.AddWithValue("$at", time.GetUtcNow().ToString("O"));
        command.ExecuteNonQuery();
    }

    private CatalogView? LoadCache()
    {
        using var connection = database.OpenConnection();
        using var command = connection.CreateCommand();
        command.CommandText = "SELECT json FROM catalog_cache WHERE id = 1";
        return command.ExecuteScalar() is string json ? JsonSerializer.Deserialize<CatalogView>(json, Json) : null;
    }
}
