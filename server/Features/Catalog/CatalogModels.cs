using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using StlaTdm.Api.Storage.SharedFolder;

namespace StlaTdm.Api.Features.Catalog;

public static class CatalogActions
{
    public const string ProjectCreate = "project.create";
    public const string ProjectRename = "project.rename";
    public const string ProjectArchive = "project.archive";
    public const string ProjectRecycle = "project.recycle";
    public const string ProjectRestore = "project.restore";
    public const string TestCreate = "test.create";
    public const string CategoryCreate = "category.create";
    public const string CategoryRename = "category.rename";
    public const string CategoryArchive = "category.archive";
    public const string FolderCreate = "folder.create";
    public const string FolderRename = "folder.rename";
    public const string FolderArchive = "folder.archive";
}

// A named, archivable node with a stable physical directory. Renaming changes only the display name.
public sealed class Node
{
    public required string Id { get; init; }
    public string? ParentId { get; set; }
    public required string Name { get; set; }
    public required string DirectoryName { get; init; }
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    public string? Description { get; set; }
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    public string? Icon { get; set; }
    public bool Archived { get; set; }
    public int Version { get; set; } = 1;
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    public RecycleMarker? Recycled { get; set; }
}

// The state classes are written into snapshots, so their collections are filled in place when a snapshot is read.
[JsonObjectCreationHandling(JsonObjectCreationHandling.Populate)]
public sealed class CatalogState
{
    public const int SnapshotFormat = 4;

    public Dictionary<string, Node> Projects { get; } = [];
}

[JsonObjectCreationHandling(JsonObjectCreationHandling.Populate)]
public sealed class ProjectScopeState : IJsonOnDeserialized
{
    public const int SnapshotFormat = 6;

    private readonly Dictionary<string, (TestDefinition Test, int Count)> _recordTests = [];
    private readonly HashSet<string> _categoriesWithTests = [];
    private readonly HashSet<string> _categoriesWithChildren = [];

    public Dictionary<string, Node> Categories { get; } = [];
    public Dictionary<string, Node> Folders { get; } = [];
    public Dictionary<string, TestDefinition> Tests { get; } = [];
    public Dictionary<string, Features.Experiments.Experiment> Experiments { get; } = [];
    public Dictionary<string, Features.Uploads.UploadItem> Uploads { get; } = [];

    internal Features.Experiments.Experiment? ActiveRecord(string id) =>
        Experiments.GetValueOrDefault(id) is { Recycled: null } record ? record : null;

    internal bool HasActiveParent(Features.Uploads.UploadItem item) =>
        item.ParentKind != Features.Uploads.UploadParents.Experiment || ActiveRecord(item.ParentId) is not null;

    // Folded from the receipts; snapshots written before this existed are not used (see SnapshotFormat).
    public List<OrganizationEvent> OrganizationHistory { get; } = [];

    internal IEnumerable<TestDefinition> TestDefinitions() => Tests.Values
        .Concat(_recordTests.Values.Select(entry => entry.Test).Where(test => !Tests.ContainsKey(test.Id)));

    internal TestDefinition? FindTest(string id) => Tests.GetValueOrDefault(id) ?? _recordTests.GetValueOrDefault(id).Test;

    internal bool HasTests(string categoryId) => _categoriesWithTests.Contains(categoryId);

    internal void AddTest(TestDefinition test)
    {
        Tests[test.Id] = test;
        _categoriesWithTests.Add(test.CategoryId);
    }

    internal void IndexCategory(Node category)
    {
        if (category.ParentId is { } parentId) _categoriesWithChildren.Add(parentId);
    }

    internal void IndexRecord(string categoryId, string name, string? previousName = null)
    {
        if (categoryId.Length == 0) return;
        var test = TestDefinition.For(categoryId, name);
        if (previousName is not null)
        {
            var previousId = TestDefinition.For(categoryId, previousName).Id;
            if (previousId == test.Id) return;
            UnindexRecord(categoryId, previousName);
        }
        var entry = _recordTests.GetValueOrDefault(test.Id);
        _recordTests[test.Id] = (entry.Test ?? test, entry.Count + 1);
        _categoriesWithTests.Add(categoryId);
    }

    internal void UnindexRecord(string categoryId, string name)
    {
        if (categoryId.Length == 0) return;
        var id = TestDefinition.For(categoryId, name).Id;
        var previous = _recordTests[id];
        if (previous.Count == 1) _recordTests.Remove(id);
        else _recordTests[id] = (previous.Test, previous.Count - 1);
    }

    void IJsonOnDeserialized.OnDeserialized()
    {
        foreach (var category in Categories.Values) IndexCategory(category);
        foreach (var test in Tests.Values) _categoriesWithTests.Add(test.CategoryId);
        foreach (var record in Experiments.Values)
        {
            if (record.Recycled is null) IndexRecord(record.CategoryId, record.Name);
            else if (record.CategoryId.Length > 0) _categoriesWithTests.Add(record.CategoryId);
        }
    }

    internal Node RequireOpenFolder(string folderId)
    {
        var folder = Folders.GetValueOrDefault(folderId)
            ?? throw new CommitConflictException(ErrorCodes.NotFound, "The resource folder does not exist.");
        for (Node? node = folder; node is not null; node = node.ParentId is { } parent ? Folders.GetValueOrDefault(parent) : null)
            if (node.Archived) throw new CommitConflictException(ErrorCodes.Archived, "The resource folder is archived.");
        return folder;
    }

    internal Node RequireOpenCategory(string categoryId, bool requireLeaf = true)
    {
        var category = Categories.GetValueOrDefault(categoryId)
            ?? throw new CommitConflictException(ErrorCodes.NotFound, "The category does not exist.");
        for (Node? node = category; node is not null; node = node.ParentId is { } parent ? Categories.GetValueOrDefault(parent) : null)
            if (node.Archived) throw new CommitConflictException(ErrorCodes.Archived, "The category is archived.");
        if (requireLeaf && _categoriesWithChildren.Contains(categoryId))
            throw new CommitConflictException(ErrorCodes.CategoryNotLeaf, "Select a category with no subcategories.");
        return category;
    }
}

public sealed record TestDefinition(string Id, string CategoryId, string Name,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingDefault)] bool PendingOnly = false)
{
    internal static string NameKey(string name) => name.Trim().ToUpperInvariant();

    // A legacy registration's name and category identify the same test as an explicitly created definition.
    public static TestDefinition For(string categoryId, string name)
    {
        var key = SHA256.HashData(Encoding.UTF8.GetBytes(categoryId + "\0" + NameKey(name)));
        return new TestDefinition(Convert.ToHexStringLower(key.AsSpan(0, 16)), categoryId, name.Trim());
    }
}

public sealed record CreatePayload(string Id, string? ParentId, string Name, string DirectoryName,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? Description = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? Icon = null);

public sealed record ProjectDetails(string? Description, string? Icon);

// Omitted details leave existing metadata alone. A supplied details object may clear the description.
public sealed record ChangePayload(string Id, string? Name, bool? Archived, int BaseVersion,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] ProjectDetails? Details = null);

public sealed record RecycleMarker(DateTimeOffset At, string Actor);

public sealed record RecycleChange(string Id, int BaseVersion);

public sealed record RecycleEntry(string Id, string ProjectId, string Name, string ProjectName, string? Vin,
    int Version, bool ProjectRecycled, RecycleMarker Recycled);

public sealed record RecycleBin(List<RecycleEntry> Projects, List<RecycleEntry> Records);

public sealed record NodeView(string Id, string? ParentId, string Name, string DirectoryName, bool Archived, int Version);

public sealed record ProjectView(
    string Id, string Name, string DirectoryName, bool Archived, int Version, List<NodeView> Categories, List<NodeView> Folders, List<TestDefinition>? Tests = null,
    string Description = "", int RecordCount = 0, int FileCount = 0, DateTimeOffset? UpdatedAt = null, string? TestDataFolderId = null,
    string? Icon = null);

public sealed record CatalogView(List<ProjectView> Projects, bool Stale);

public static class CatalogReducers
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public static void ApplyCatalog(CatalogState state, CommitRecord receipt, JsonElement body)
    {
        switch (receipt.Action)
        {
            case CatalogActions.ProjectCreate:
                Create(state.Projects, body);
                break;
            case CatalogActions.ProjectRename or CatalogActions.ProjectArchive:
                Change(state.Projects, body);
                break;
            case CatalogActions.ProjectRecycle or CatalogActions.ProjectRestore:
                var change = body.Deserialize<RecycleChange>(Json)!;
                var project = state.Projects[change.Id];
                project.Recycled = receipt.Action == CatalogActions.ProjectRecycle ? new(receipt.At, receipt.Actor) : null;
                project.Version++;
                break;
        }
    }

    public static void ApplyProject(ProjectScopeState state, CommitRecord receipt, JsonElement body)
    {
        switch (receipt.Action)
        {
            case CatalogActions.TestCreate:
                var test = body.Deserialize<TestDefinition>(Json)!;
                state.AddTest(test);
                break;
            case CatalogActions.CategoryCreate:
                state.IndexCategory(Create(state.Categories, body));
                break;
            case CatalogActions.CategoryRename or CatalogActions.CategoryArchive:
                Change(state.Categories, body);
                break;
            case CatalogActions.FolderCreate:
            {
                var folder = Create(state.Folders, body);
                OrganizationReducers.Add(state, receipt, OrganizationKinds.FolderCreated, folder.Id, folder.Name, [], OrganizationReducers.PathOf(state, folder.Id));
                break;
            }
            case CatalogActions.FolderRename or CatalogActions.FolderArchive:
            {
                var change = body.Deserialize<ChangePayload>(Json)!;
                var folder = state.Folders.GetValueOrDefault(change.Id);
                var from = folder is null ? [] : OrganizationReducers.PathOf(state, folder.Id);
                Change(state.Folders, body);
                if (folder is not null && change.Name is not null && change.Name != from[^1])
                    OrganizationReducers.Add(state, receipt, OrganizationKinds.FolderRenamed, folder.Id, folder.Name, from, OrganizationReducers.PathOf(state, folder.Id));
                break;
            }
            case OrganizationActions.FolderMove:
                OrganizationReducers.MoveFolder(state, receipt, body);
                break;
            case Features.Experiments.ExperimentActions.Create or Features.Experiments.ExperimentActions.Update
                or Features.Experiments.ExperimentActions.Validity or Features.Experiments.ExperimentActions.Recycle
                or Features.Experiments.ExperimentActions.Restore:
                Features.Experiments.ExperimentReducers.Apply(state, receipt, body);
                break;
            case Features.Uploads.UploadActions.Publish or Features.Uploads.UploadActions.Withdraw or Features.Uploads.UploadActions.Move:
                Features.Uploads.UploadReducers.Apply(state, receipt, body);
                break;
        }
    }

    private static Node Create(Dictionary<string, Node> nodes, JsonElement body)
    {
        var payload = body.Deserialize<CreatePayload>(Json)!;
        return nodes[payload.Id] = new Node
        {
            Id = payload.Id, ParentId = payload.ParentId, Name = payload.Name, DirectoryName = payload.DirectoryName,
            Description = payload.Description, Icon = payload.Icon,
        };
    }

    private static void Change(Dictionary<string, Node> nodes, JsonElement body)
    {
        var payload = body.Deserialize<ChangePayload>(Json)!;
        if (!nodes.TryGetValue(payload.Id, out var node))
        {
            return;
        }
        if (payload.Name is not null) node.Name = payload.Name;
        if (payload.Archived is not null) node.Archived = payload.Archived.Value;
        if (payload.Details is { } details)
        {
            node.Description = details.Description;
            node.Icon = details.Icon;
        }
        node.Version++;
    }

    public static NodeView View(Node n) => new(n.Id, n.ParentId, n.Name, n.DirectoryName, n.Archived, n.Version);
}
