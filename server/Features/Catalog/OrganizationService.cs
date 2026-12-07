using StlaTdm.Api.Features.Team;
using StlaTdm.Api.Features.Uploads;
using StlaTdm.Api.Features.Workspace;
using StlaTdm.Api.Storage.SharedFolder;

namespace StlaTdm.Api.Features.Catalog;

// An organization event for the history list: members by name; locations are folder names from the project root.
public sealed record OrganizationEntry(
    long Seq, DateTimeOffset At, string ActorId, string ActorName, string Kind, string SubjectId, string SubjectName,
    string[] From, string[] To, string? RecordId);

// Moves and history of project folders and materials. A move is a logical change published as one receipt under the
// project's log lock: folders and originals keep their IDs and physical directories, so links and downloads stay valid.
public sealed class OrganizationService(CatalogService catalog, WorkspaceStore workspace, TeamService team)
{
    private string Shared() =>
        workspace.Get()?.SharedPath ?? throw new SharedFolderException(ErrorCodes.SharedDisconnected, "No shared folder is configured.");

    public async Task MoveFolderAsync(string opId, string projectId, string folderId, string? parentId, int baseVersion, string actor)
    {
        if (folderId == TestDataFolder.Id(projectId))
            throw new CommitConflictException(ErrorCodes.InvalidTarget, "The Test data folder cannot be moved.");
        var shared = Shared();
        await catalog.RequireOpenProjectAsync(shared, projectId);
        var replayer = catalog.Project(shared, projectId);
        await replayer.RefreshAsync();
        await catalog.PublishProjectAsync(shared, projectId, replayer, OrganizationActions.FolderMove, opId, folderId, new MoveFolderPayload(folderId, parentId, baseVersion), actor, s =>
        {
            var folder = CatalogService.RequireNode(s.Folders, folderId, baseVersion);
            s.RequireOpenFolder(folderId);
            if (parentId is not null)
            {
                s.RequireOpenFolder(parentId);
                for (var node = s.Folders[parentId]; node is not null; node = node.ParentId is { } up ? s.Folders.GetValueOrDefault(up) : null)
                {
                    if (node.Id == folderId) throw new CommitConflictException(ErrorCodes.InvalidTarget, "A folder cannot be moved into itself or its own subfolder.");
                }
            }
            if (folder.ParentId == parentId) throw new CommitConflictException(ErrorCodes.InvalidTarget, "The folder is already there.");
            CatalogService.RequireUniqueName(s.Folders.Values, folder.Name, folder.Id, parentId);
        }, null);
    }

    public async Task MoveMaterialAsync(string opId, string projectId, string itemId, string folderId, string actor)
    {
        var shared = Shared();
        await catalog.RequireOpenProjectAsync(shared, projectId);
        var replayer = catalog.Project(shared, projectId);
        await replayer.RefreshAsync();
        await catalog.PublishProjectAsync(shared, projectId, replayer, UploadActions.Move, opId, itemId, new MoveUpload(itemId, folderId), actor, s =>
        {
            var item = s.Uploads.GetValueOrDefault(itemId) ?? throw new CommitConflictException(ErrorCodes.NotFound, "That upload does not exist.");
            if (item.Withdrawn) throw new CommitConflictException(ErrorCodes.Withdrawn, "This upload was withdrawn.");
            if (item.FolderId is { } source) s.RequireOpenFolder(source);
            if (item.ParentKind == UploadParents.Experiment)
            {
                var record = s.ActiveRecord(item.ParentId)
                    ?? throw new CommitConflictException(ErrorCodes.NotFound, "The record does not exist.");
                if (record.CategoryId.Length > 0) s.RequireOpenCategory(record.CategoryId, requireLeaf: false);
            }
            s.RequireOpenFolder(folderId);
            if (item.FolderId == folderId) throw new CommitConflictException(ErrorCodes.InvalidTarget, "The material is already in that folder.");
            if (s.Uploads.Values.Any(u => TestDataFolder.Location(projectId, u) == folderId && !u.Withdrawn && u.ItemId != itemId
                    && string.Equals(u.RootName, item.RootName, StringComparison.OrdinalIgnoreCase)))
                throw new CommitConflictException(ErrorCodes.NameConflict, "The folder already has an item with that name.");
        }, null);
    }

    // Newest first. Every event keeps who did it and when; earlier registration and upload events stay in the list.
    public async Task<List<OrganizationEntry>> HistoryAsync(string projectId)
    {
        var shared = Shared();
        await catalog.RequireProjectAsync(shared, projectId);
        var replayer = catalog.Project(shared, projectId);
        await replayer.RefreshAsync();
        var names = (await team.ListMembersAsync()).Members.ToDictionary(m => m.MemberId, m => m.DisplayName);
        var events = replayer.Read(s => s.OrganizationHistory.Where(e => e.RecordId is null || s.ActiveRecord(e.RecordId) is not null).ToList());
        return events.OrderByDescending(e => e.Seq)
            .Select(e => new OrganizationEntry(e.Seq, e.At, e.ActorId, names.GetValueOrDefault(e.ActorId, e.ActorId), e.Kind, e.SubjectId, e.SubjectName, e.From, e.To, e.RecordId))
            .ToList();
    }
}
