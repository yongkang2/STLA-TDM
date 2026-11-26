using System.Text.Json;
using System.Text.Json.Serialization;
using StlaTdm.Api.Storage.SharedFolder;

namespace StlaTdm.Api.Features.Catalog;

public static class CatalogActions
{
    public const string ProjectCreate = "project.create";
    public const string ProjectRename = "project.rename";
    public const string ProjectArchive = "project.archive";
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
    public string? ParentId { get; init; }
    public required string Name { get; set; }
    public required string DirectoryName { get; init; }
    public bool Archived { get; set; }
    public int Version { get; set; } = 1;
}

// The state classes are written into snapshots, so their collections are filled in place when a snapshot is read.
[JsonObjectCreationHandling(JsonObjectCreationHandling.Populate)]
public sealed class CatalogState
{
    public Dictionary<string, Node> Projects { get; } = [];
}

[JsonObjectCreationHandling(JsonObjectCreationHandling.Populate)]
public sealed class ProjectScopeState
{
    public Dictionary<string, Node> Categories { get; } = [];
    public Dictionary<string, Node> Folders { get; } = [];
    public Dictionary<string, Features.Experiments.Experiment> Experiments { get; } = [];
    public Dictionary<string, Features.Uploads.UploadItem> Uploads { get; } = [];
}

public sealed record CreatePayload(string Id, string? ParentId, string Name, string DirectoryName);

public sealed record ChangePayload(string Id, string? Name, bool? Archived, int BaseVersion);

public sealed record NodeView(string Id, string? ParentId, string Name, string DirectoryName, bool Archived, int Version);

public sealed record ProjectView(
    string Id, string Name, string DirectoryName, bool Archived, int Version, List<NodeView> Categories, List<NodeView> Folders);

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
        }
    }

    public static void ApplyProject(ProjectScopeState state, CommitRecord receipt, JsonElement body)
    {
        switch (receipt.Action)
        {
            case CatalogActions.CategoryCreate:
                Create(state.Categories, body);
                break;
            case CatalogActions.CategoryRename or CatalogActions.CategoryArchive:
                Change(state.Categories, body);
                break;
            case CatalogActions.FolderCreate:
                Create(state.Folders, body);
                break;
            case CatalogActions.FolderRename or CatalogActions.FolderArchive:
                Change(state.Folders, body);
                break;
            case Features.Experiments.ExperimentActions.Create or Features.Experiments.ExperimentActions.Update or Features.Experiments.ExperimentActions.Validity:
                Features.Experiments.ExperimentReducers.Apply(state, receipt, body);
                break;
            case Features.Uploads.UploadActions.Publish or Features.Uploads.UploadActions.Withdraw:
                Features.Uploads.UploadReducers.Apply(state, receipt, body);
                break;
        }
    }

    private static void Create(Dictionary<string, Node> nodes, JsonElement body)
    {
        var payload = body.Deserialize<CreatePayload>(Json)!;
        nodes[payload.Id] = new Node { Id = payload.Id, ParentId = payload.ParentId, Name = payload.Name, DirectoryName = payload.DirectoryName };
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
        node.Version++;
    }

    public static NodeView View(Node n) => new(n.Id, n.ParentId, n.Name, n.DirectoryName, n.Archived, n.Version);
}
