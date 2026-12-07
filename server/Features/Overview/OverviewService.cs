using StlaTdm.Api.Features.Catalog;
using StlaTdm.Api.Features.Experiments;
using StlaTdm.Api.Features.Team;
using StlaTdm.Api.Features.Uploads;
using StlaTdm.Api.Features.Workspace;
using StlaTdm.Api.Storage.SharedFolder;

namespace StlaTdm.Api.Features.Overview;

public static class ActivityKinds
{
    public const string Registered = "registered";
    public const string Uploaded = "uploaded";
    public const string Edited = "edited";
    public const string Validity = "validity";
}

// One operation on the overview calendar. Record fields are set for record events and for uploads onto a record;
// FolderId and FolderName are set for uploads into a project folder.
public sealed record ActivityItem(
    string Id, string Kind, DateTimeOffset At, string ProjectId, string ProjectName, string ActorId, string ActorName,
    string? RecordId, string? RecordName, string? Vin, string? Validity, List<string> Fields,
    string? UploadItemId, string? UploadName, string? ParentKind, string? FolderId, string? FolderName);

public sealed record OverviewActivity(List<ActivityItem> Items, bool Stale);

// Daily activity is read from the published project logs (the same history the record drawer shows and the upload items),
// so there is no second audit source that could disagree with them.
public sealed class OverviewService(CatalogService catalog, TeamService team, WorkspaceStore workspace)
{
    public static readonly TimeSpan MaxWindow = TimeSpan.FromDays(70);

    // Returns null when `projectId` names no project.
    public async Task<OverviewActivity?> ActivityAsync(DateTimeOffset from, DateTimeOffset to, string? projectId)
    {
        var view = await catalog.GetAsync();
        if (projectId is not null && view.Projects.All(p => p.Id != projectId)) return null;
        var names = await MemberNamesAsync();
        var shared = workspace.Get()?.SharedPath;
        var items = new List<ActivityItem>();
        var stale = view.Stale || shared is null;
        foreach (var project in view.Projects.Where(p => projectId is null || p.Id == projectId))
        {
            if (shared is null) break;
            var replayer = catalog.Project(shared, project.Id);
            try
            {
                await replayer.RefreshAsync();
            }
            catch (SharedFolderException)
            {
                stale = true;
            }
            items.AddRange(replayer.Read(s => Collect(s, project, names, from, to)));
        }
        return new OverviewActivity(items.OrderByDescending(i => i.At).ThenBy(i => i.Id, StringComparer.Ordinal).ToList(), stale);
    }

    private static List<ActivityItem> Collect(ProjectScopeState state, ProjectView project, Dictionary<string, string> names, DateTimeOffset from, DateTimeOffset to)
    {
        bool Inside(DateTimeOffset at) => at >= from && at < to;
        string Actor(string id) => names.GetValueOrDefault(id, id);
        var items = new List<ActivityItem>();
        foreach (var record in state.Experiments.Values.Where(e => e.Recycled is null))
        {
            foreach (var h in record.History.Where(h => Inside(h.At) && h.Kind is HistoryKinds.Registered or HistoryKinds.Edited or HistoryKinds.Validity))
            {
                var kind = h.Kind switch
                {
                    HistoryKinds.Registered => ActivityKinds.Registered,
                    HistoryKinds.Validity => ActivityKinds.Validity,
                    _ => ActivityKinds.Edited,
                };
                items.Add(new ActivityItem(
                    $"{project.Id}:{record.Id}:{h.Seq}", kind, h.At, project.Id, project.Name, h.ActorId, Actor(h.ActorId),
                    record.Id, record.Name, record.Vin, kind == ActivityKinds.Validity ? h.Changes.LastOrDefault()?.After : null,
                    h.Changes.Select(c => c.Field).ToList(), null, null, null, null, null));
            }
        }
        foreach (var upload in state.Uploads.Values.Where(u => Inside(u.UploadedAt) && state.HasActiveParent(u)))
        {
            var record = upload.ParentKind == UploadParents.Experiment ? state.Experiments.GetValueOrDefault(upload.ParentId) : null;
            var folder = upload.ParentKind == UploadParents.Folder ? state.Folders.GetValueOrDefault(upload.FolderId ?? upload.ParentId) : null;
            items.Add(new ActivityItem(
                $"{project.Id}:upload:{upload.ItemId}", ActivityKinds.Uploaded, upload.UploadedAt, project.Id, project.Name, upload.UploadedBy, Actor(upload.UploadedBy),
                record?.Id, record?.Name, record?.Vin, null, [], upload.ItemId, upload.RootName, upload.ParentKind, folder?.Id, folder?.Name));
        }
        return items;
    }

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
