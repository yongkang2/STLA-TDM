using System.Collections.Concurrent;
using System.Text.Json;
using StlaTdm.Api.Features.Experiments;
using StlaTdm.Api.Features.Sync;
using StlaTdm.Api.Features.Team;
using StlaTdm.Api.Features.Workspace;
using StlaTdm.Api.Storage.SharedFolder;
using StlaTdm.Api.Storage.Sqlite;

namespace StlaTdm.Api.Features.Catalog;

// Vehicles (projects), test categories, and resource folders. Every change is published to the shared
// drive; reads replay the logs incrementally and fall back to the last copy when the drive is away.
public sealed class CatalogService(WorkspaceStore workspace, StateDatabase database, TimeProvider time, OutboxStore outbox, RosterStore rosters)
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    private readonly ConcurrentDictionary<string, ScopeReplayer<CatalogState>> _catalogs = new();
    private readonly ConcurrentDictionary<string, ScopeReplayer<ProjectScopeState>> _projects = new();
    private readonly ConcurrentDictionary<string, string> _savedRecycleVisibility = new();

    private string Shared() =>
        workspace.Get()?.SharedPath ?? throw new SharedFolderException(ErrorCodes.SharedDisconnected, "No shared folder is configured.");

    private ScopeReplayer<CatalogState> Catalog(string shared)
    {
        var dir = CommitLog.CatalogDirectory(shared);
        return _catalogs.GetOrAdd(dir, d => new ScopeReplayer<CatalogState>(d, () => new CatalogState(),
            CatalogReducers.ApplyCatalog, shared, snapshotFormat: CatalogState.SnapshotFormat));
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
            var catalog = await RefreshVisibilityAsync(shared);
            var ids = catalog.Read(s => s.Projects.Values.Where(p => p.Recycled is null).Select(p => p.Id).ToList());
            var projects = new List<ProjectView>();
            foreach (var id in ids)
            {
                var replayer = Project(shared, id);
                await replayer.RefreshAsync();
                var node = catalog.Read(s => s.Projects[id]);
                if (node.Recycled is not null) continue;
                projects.Add(replayer.Read(s => new ProjectView(
                    node.Id, node.Name, node.DirectoryName, node.Archived, node.Version,
                    s.Categories.Values.Select(CatalogReducers.View).ToList(),
                    s.Folders.Values.Select(CatalogReducers.View).Concat(
                        node.Archived && !s.Folders.ContainsKey(TestDataFolder.Id(id))
                            ? [new NodeView(TestDataFolder.Id(id), null, "Test data", "", false, 1)]
                            : []).ToList(),
                    s.TestDefinitions().OrderBy(test => test.Name, StringComparer.CurrentCultureIgnoreCase).ToList(),
                    Description: node.Description ?? "",
                    RecordCount: s.Experiments.Values.Count(e => e.Recycled is null),
                    FileCount: s.Uploads.Values.Count(u => !u.Withdrawn && s.HasActiveParent(u)),
                    UpdatedAt: s.Experiments.Values.Where(e => e.Recycled is null).Select(e => (DateTimeOffset?)e.UpdatedAt)
                        .Concat(s.Uploads.Values.Where(s.HasActiveParent).Select(u => (DateTimeOffset?)u.UploadedAt)).Max(),
                    TestDataFolderId: TestDataFolder.Id(id),
                    Icon: node.Icon)));
            }
            var view = new CatalogView(projects.OrderBy(p => p.Name, StringComparer.CurrentCultureIgnoreCase).ToList(), false);
            SaveCache(view);
            return view;
        }
        catch (SharedFolderException e) when (e.Code != ErrorCodes.UnsupportedFormat && LoadCache() is { } cached)
        {
            var recycled = KnownRecycledProjects();
            return cached with
            {
                Stale = true, Projects = cached.Projects.Where(project => !recycled.Contains(project.Id)).Select(project => project.Tests is null
                    ? project with { Tests = LegacyCachedTests(project.Id) }
                    : project).ToList(),
            };
        }
    }

    public async Task<ProjectView> CreateProjectAsync(string opId, string name, string actor, string? description = null, string? icon = null)
    {
        var shared = Shared();
        var catalog = await RefreshVisibilityAsync(shared);
        var id = Guid.ParseExact(opId, "N").ToString("D");
        if (catalog.Read(s => s.Projects.ContainsKey(id)))
        {
            await EnsureTestDataFolderAsync(id, actor);
            return (await GetAsync()).Projects.First(p => p.Id == id);
        }
        var dir = catalog.Read(s => UniqueDirectory(s.Projects.Values.Select(p => p.DirectoryName), name, id));
        var payload = new CreatePayload(id, null, name, dir, description, icon);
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
        var shared = Shared();
        await RequireProjectAsync(shared, projectId);
        var replayer = Project(shared, projectId);
        await replayer.RefreshAsync();
        var id = TestDataFolder.Id(projectId);
        if (replayer.Read(s => s.Folders.GetValueOrDefault(id)) is { } existing)
            return CatalogReducers.View(existing);
        // Candidate names and operation IDs are independent of the client locale.
        for (var attempt = 0; ; attempt++)
        {
            try
            {
                return await CreateFolderAsync(TestDataFolder.OperationId(projectId), projectId, null, "Test data", actor, id);
            }
            catch (CommitConflictException error) when (error.Code == ErrorCodes.NameConflict && attempt < 2)
            {
                // A sibling may have claimed the candidate since the pre-read. Refresh and try the next available one.
            }
        }
    }

    public async Task ChangeProjectAsync(string opId, string id, string? name, bool? archived, int baseVersion, string actor,
        ProjectDetails? details = null)
    {
        var shared = Shared();
        var catalog = await RefreshVisibilityAsync(shared);
        var action = archived is not null && name is null && details is null ? CatalogActions.ProjectArchive : CatalogActions.ProjectRename;
        await PublishAsync(catalog, action, opId, id, new ChangePayload(id, name, archived, baseVersion, details), actor, s =>
        {
            var node = RequireNode(s.Projects, id, baseVersion);
            RequireActive(node);
            if (details is not null && node.Archived)
                throw new CommitConflictException(ErrorCodes.Archived, "The project is archived.");
            if (name is not null) RequireUniqueName(s.Projects.Values, name, node.Id, null);
        }, null);
    }

    public async Task<RecycleBin> GetRecycleBinAsync()
    {
        var shared = Shared();
        var catalog = await RefreshVisibilityAsync(shared);
        var projects = catalog.Read(s => s.Projects.Values.Select(p => (p.Id, p.Name, p.Version, p.Recycled)).ToList());
        var deletedProjects = new List<RecycleEntry>();
        var deletedRecords = new List<RecycleEntry>();
        foreach (var project in projects)
        {
            if (project.Recycled is { } deleted)
                deletedProjects.Add(new(project.Id, project.Id, project.Name, project.Name, null, project.Version, true, deleted));
            var replayer = Project(shared, project.Id);
            await replayer.RefreshAsync();
            deletedRecords.AddRange(replayer.Read(s => s.Experiments.Values
                .Where(e => e.Recycled is not null)
                .Select(e => new RecycleEntry(e.Id, project.Id, e.Name, project.Name, e.Vin, e.Version, project.Recycled is not null, e.Recycled!))
                .ToList()));
        }
        return new(deletedProjects.OrderByDescending(e => e.Recycled.At).ToList(), deletedRecords.OrderByDescending(e => e.Recycled.At).ToList());
    }

    public async Task SetProjectRecycledAsync(string opId, string id, int version, bool recycled, string actor)
    {
        var shared = Shared();
        var catalog = await RefreshVisibilityAsync(shared);
        if (catalog.Read(s => !s.Projects.ContainsKey(id)))
            throw new CommitConflictException(ErrorCodes.NotFound, "The project does not exist.");
        // Project writers validate against the catalog while holding the project log lock.
        await Project(shared, id).Log.WithWriteLockAsync(() =>
            PublishAsync(catalog, recycled ? CatalogActions.ProjectRecycle : CatalogActions.ProjectRestore,
                opId, id, new RecycleChange(id, version), actor, s =>
                {
                    var node = RequireNode(s.Projects, id, version);
                    CheckRecycleTransition(node.Recycled, recycled);
                    rosters.EnableRecycleFormat(shared);
                }, null));
        await RefreshVisibilityAsync(shared);
    }

    public async Task SetRecordRecycledAsync(string opId, string projectId, string id, int version, bool recycled, string actor)
    {
        var shared = Shared();
        var catalog = await RefreshVisibilityAsync(shared);
        if (catalog.Read(s => !s.Projects.ContainsKey(projectId)))
            throw new CommitConflictException(ErrorCodes.NotFound, "The project does not exist.");
        var project = Project(shared, projectId);
        await project.RefreshAsync();
        await PublishProjectAsync(shared, projectId, project, recycled ? ExperimentActions.Recycle : ExperimentActions.Restore,
            opId, id, new RecycleChange(id, version), actor, s =>
            {
                var record = s.Experiments.GetValueOrDefault(id)
                    ?? throw new CommitConflictException(ErrorCodes.NotFound, "The record does not exist.");
                if (record.Version != version)
                    throw new CommitConflictException(ErrorCodes.VersionConflict, "The record was changed by someone else.");
                CheckRecycleTransition(record.Recycled, recycled);
                rosters.EnableRecycleFormat(shared);
            }, null);
    }

    private static void CheckRecycleTransition(RecycleMarker? marker, bool recycled)
    {
        if ((marker is not null) == recycled)
            throw new CommitConflictException(ErrorCodes.VersionConflict, "The item already has this recycle status.");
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

    public Task<NodeView> CreateFolderAsync(string opId, string projectId, string? parentId, string name, string actor) =>
        CreateFolderAsync(opId, projectId, parentId, name, actor, null);

    private async Task<NodeView> CreateFolderAsync(string opId, string projectId, string? parentId, string name, string actor, string? automaticId)
    {
        var shared = Shared();
        var project = await RequireOpenProjectAsync(shared, projectId);
        var replayer = Project(shared, projectId);
        await replayer.RefreshAsync();
        var id = automaticId ?? Guid.ParseExact(opId, "N").ToString("D");
        if (id == TestDataFolder.Id(projectId) && parentId is not null)
            throw new CommitConflictException(ErrorCodes.InvalidTarget, "The Test data folder must be at the project root.");
        if (replayer.Read(s => s.Folders.TryGetValue(id, out _)))
        {
            return replayer.Read(s => CatalogReducers.View(s.Folders[id]));
        }
        if (parentId is not null) replayer.Read(s => s.RequireOpenFolder(parentId));
        if (automaticId is not null)
        {
            name = replayer.Read(s =>
            {
                var names = s.Folders.Values.Where(f => f.ParentId is null).Select(f => f.Name.Trim()).ToHashSet(StringComparer.OrdinalIgnoreCase);
                var directories = s.Folders.Values.Select(f => f.DirectoryName).ToHashSet(StringComparer.OrdinalIgnoreCase);
                var candidate = "Test data";
                for (var suffix = 2; names.Contains(candidate) || directories.Contains(UniqueDirectory(directories, candidate, id)); suffix++)
                    candidate = $"Test data ({suffix})";
                return candidate;
            });
        }
        var dir = replayer.Read(s => UniqueDirectory(s.Folders.Values.Select(f => f.DirectoryName), name, id));
        var payload = new CreatePayload(id, parentId, name, dir);
        // A different candidate gets its own deterministic operation; an earlier failed candidate stays immutable.
        if (automaticId is not null && (name != "Test data" || dir != "Test data"))
            opId = TestDataFolder.CandidateOperationId(projectId, ChangeStore.Serialize(payload));
        try
        {
            await PublishProjectAsync(shared, projectId, replayer, CatalogActions.FolderCreate, opId, id, payload, actor, s =>
            {
                if (automaticId is not null && s.Folders.ContainsKey(id))
                    throw new CommitConflictException(ErrorCodes.VersionConflict, "The Test data folder was created by another client.");
                if (parentId is not null) s.RequireOpenFolder(parentId);
                RequireUniqueName(s.Folders.Values, name, null, parentId);
                RequireUniqueDirectory(s.Folders.Values, dir, null);
            }, () => Directory.CreateDirectory(Path.Combine(shared, project.DirectoryName, "resources", dir)));
        }
        catch (CommitConflictException) when (automaticId is not null)
        {
            await replayer.RefreshAsync();
            if (!replayer.Read(s => s.Folders.ContainsKey(id))) throw;
        }
        await replayer.RefreshAsync();
        return replayer.Read(s => CatalogReducers.View(s.Folders[id]));
    }

    public async Task ChangeFolderAsync(string opId, string projectId, string folderId, string? name, bool? archived, int baseVersion, string actor)
    {
        if (folderId == TestDataFolder.Id(projectId) && archived is not null)
            throw new CommitConflictException(ErrorCodes.InvalidTarget, "The Test data folder cannot be archived.");
        var shared = Shared();
        var project = await RequireProjectAsync(shared, projectId);
        if (name is not null && archived is null && project.Archived)
            throw new CommitConflictException(ErrorCodes.Archived, "That vehicle is archived.");
        var replayer = Project(shared, projectId);
        await replayer.RefreshAsync();
        var action = archived is not null && name is null ? CatalogActions.FolderArchive : CatalogActions.FolderRename;
        await PublishProjectAsync(shared, projectId, replayer, action, opId, folderId, new ChangePayload(folderId, name, archived, baseVersion), actor, s =>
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

    internal async Task<string[]> BackupDirectoriesAsync(string shared)
    {
        var catalog = await RefreshVisibilityAsync(shared);
        return catalog.Read(state => state.Projects.Values.Select(project => project.DirectoryName).ToArray());
    }

    // Reading and downloading stay possible for archived vehicles.
    public async Task<Node> RequireProjectAsync(string shared, string projectId)
    {
        var catalog = await RefreshVisibilityAsync(shared);
        return catalog.Read(s => RequireActive(s.Projects.GetValueOrDefault(projectId)
            ?? throw new CommitConflictException(ErrorCodes.NotFound, "That vehicle does not exist.")));
    }

    private static Node RequireActive(Node project) =>
        project.Recycled is not null
            ? throw RecycledProject()
            : project;

    private static CommitConflictException RecycledProject() =>
        new(ErrorCodes.ProjectRecycled, "The project is in the recycle bin.");

    internal void RequireNotKnownRecycled(string projectId)
    {
        if (KnownRecycledProjects().Contains(projectId)) throw RecycledProject();
    }

    private HashSet<string> KnownRecycledProjects()
    {
        if (workspace.Get() is not { } config) return [];
        using var connection = database.OpenConnection();
        using var command = connection.CreateCommand();
        command.CommandText = "SELECT project_ids FROM project_recycle_cache WHERE shared_path = $shared";
        command.Parameters.AddWithValue("$shared", config.SharedPath);
        return command.ExecuteScalar() is string json ? JsonSerializer.Deserialize<HashSet<string>>(json, Json)! : [];
    }

    private async Task<ScopeReplayer<CatalogState>> RefreshVisibilityAsync(string shared)
    {
        var catalog = Catalog(shared);
        await catalog.RefreshAsync();
        catalog.Read(state =>
        {
            var ids = state.Projects.Values.Where(p => p.Recycled is not null).Select(p => p.Id).Order();
            var json = JsonSerializer.Serialize(ids, Json);
            if (_savedRecycleVisibility.GetValueOrDefault(shared) == json) return false;
            using var connection = database.OpenConnection();
            using var command = connection.CreateCommand();
            command.CommandText = """
                INSERT INTO project_recycle_cache (shared_path, project_ids) VALUES ($shared, $ids)
                ON CONFLICT(shared_path) DO UPDATE SET project_ids = excluded.project_ids
                WHERE project_ids <> excluded.project_ids
                """;
            command.Parameters.AddWithValue("$shared", shared);
            command.Parameters.AddWithValue("$ids", json);
            command.ExecuteNonQuery();
            _savedRecycleVisibility[shared] = json;
            return true;
        });
        return catalog;
    }

    internal Task PublishProjectAsync(string shared, string projectId, ScopeReplayer<ProjectScopeState> replayer,
        string action, string opId, string targetId, object payload, string actor, Action<ProjectScopeState> validate, Action? prepare) =>
        PublishAsync(replayer, action, opId, targetId, payload, actor, validate, prepare,
            () => RequireProjectAsync(shared, projectId).GetAwaiter().GetResult());

    private static async Task PublishAsync<TState>(
        ScopeReplayer<TState> replayer, string action, string opId, string targetId, object payload, string actor,
        Action<TState> validate, Action? prepare, Action? guard = null)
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
            guard?.Invoke();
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
