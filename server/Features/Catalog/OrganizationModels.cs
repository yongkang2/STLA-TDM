using System.Text.Json;
using StlaTdm.Api.Features.Uploads;
using StlaTdm.Api.Storage.SharedFolder;

namespace StlaTdm.Api.Features.Catalog;

public static class OrganizationKinds
{
    public const string FolderCreated = "folder-created";
    public const string FolderRenamed = "folder-renamed";
    public const string FolderMoved = "folder-moved";
    public const string MaterialAdded = "material-added";
    public const string MaterialMoved = "material-moved";
    public const string MaterialWithdrawn = "material-withdrawn";
}

public static class OrganizationActions
{
    public const string FolderMove = "folder.move";
}

public sealed record MoveFolderPayload(string Id, string? ParentId, int BaseVersion);

public sealed record MoveUploadPayload(string ItemId, string FolderId);

// One published organization change, folded from the receipts. From and To are logical locations as folder names
// from the project root; for folders the location includes the folder itself, for materials it is the containing folder.
// A material filed under a test record has empty locations and names that record.
public sealed record OrganizationEvent(
    long Seq, DateTimeOffset At, string ActorId, string Kind, string SubjectId, string SubjectName, string[] From, string[] To, string? RecordId = null);

public static class OrganizationReducers
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public static string[] PathOf(ProjectScopeState state, string? folderId)
    {
        var names = new List<string>();
        for (var node = folderId is null ? null : state.Folders.GetValueOrDefault(folderId); node is not null && names.Count < 1000;
             node = node.ParentId is { } parent ? state.Folders.GetValueOrDefault(parent) : null)
        {
            names.Insert(0, node.Name);
        }
        return [.. names];
    }

    public static void Add(ProjectScopeState state, CommitRecord receipt, string kind, string subjectId, string subjectName, string[] from, string[] to, string? recordId = null) =>
        state.OrganizationHistory.Add(new OrganizationEvent(receipt.Seq, receipt.At, receipt.Actor, kind, subjectId, subjectName, from, to, recordId));

    public static void MoveFolder(ProjectScopeState state, CommitRecord receipt, JsonElement body)
    {
        var move = body.Deserialize<MoveFolderPayload>(Json)!;
        if (!state.Folders.TryGetValue(move.Id, out var folder)) return;
        var from = PathOf(state, folder.Id);
        folder.ParentId = move.ParentId;
        folder.Version++;
        Add(state, receipt, OrganizationKinds.FolderMoved, folder.Id, folder.Name, from, PathOf(state, folder.Id));
    }
}
