using System.Text.Json;
using StlaTdm.Api.Features.Catalog;
using StlaTdm.Api.Features.Experiments;
using StlaTdm.Api.Storage.SharedFolder;

namespace StlaTdm.Api.Features.Uploads;

public static class UploadActions
{
    public const string Publish = "upload.publish";
    public const string Withdraw = "upload.withdraw";
    public const string Move = "upload.move";
}

public static class UploadParents
{
    public const string Experiment = "experiment";
    public const string Folder = "folder";
}

public static class UploadStates
{
    public const string Staging = "staging";
    public const string Ready = "ready";
    public const string Published = "published";
    public const string Failed = "failed";
}

// A published upload item: one ZIP/7z file, one file, or one whole folder with its original layout.
public sealed class UploadItem
{
    public required string ItemId { get; init; }
    public required string ParentKind { get; init; }
    public required string ParentId { get; set; }

    // Where the original lives on the shared drive once the item moved to another folder; null means under ParentId.
    public string? StorageParentId { get; set; }
    // Optional project-file placement; record ownership and physical storage remain under ParentId.
    public string? ProjectFolderId { get; set; }
    [System.Text.Json.Serialization.JsonIgnore]
    public string? FolderId => ParentKind == UploadParents.Folder ? ParentId : ProjectFolderId;
    public required string Kind { get; init; }
    public required string RootName { get; init; }
    public required long ByteSize { get; init; }
    public required int EntryCount { get; init; }
    public required string ManifestDigest { get; init; }
    public string? Comment { get; init; }
    public required string UploadedBy { get; init; }
    public required DateTimeOffset UploadedAt { get; init; }
    public bool Withdrawn { get; set; }
    public string? WithdrawnBy { get; set; }
    public DateTimeOffset? WithdrawnAt { get; set; }
}

public sealed record PublishUpload(
    string ItemId, string ParentKind, string ParentId, string Kind, string RootName, long ByteSize, int EntryCount,
    string ManifestDigest, string? Comment, string UploadedBy);

public sealed record WithdrawUpload(string ItemId);

public sealed record MoveUpload(string ItemId, string FolderId);

public sealed record ManifestEntry(string Path, string EntryKind, long Size, string? Sha256);

// Written once to the shared drive when an item is published; downloads and audits read it.
public sealed record Manifest(string ItemId, string Kind, string RootName, DateTimeOffset CreatedAt, List<ManifestEntry> Entries);

public static class UploadReducers
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public static void Apply(ProjectScopeState state, CommitRecord receipt, JsonElement body)
    {
        switch (receipt.Action)
        {
            case UploadActions.Publish:
            {
                var p = body.Deserialize<PublishUpload>(Json)!;
                state.Uploads[p.ItemId] = new UploadItem
                {
                    ItemId = p.ItemId, ParentKind = p.ParentKind, ParentId = p.ParentId, Kind = p.Kind, RootName = p.RootName, ByteSize = p.ByteSize,
                    EntryCount = p.EntryCount, ManifestDigest = p.ManifestDigest, Comment = p.Comment, UploadedBy = p.UploadedBy,
                    UploadedAt = receipt.At,
                };
                Touch(state, p.ParentKind, p.ParentId, receipt);
                RecordHistory(state, state.Uploads[p.ItemId], receipt, HistoryKinds.Uploaded);
                if (p.ParentKind == UploadParents.Folder)
                    OrganizationReducers.Add(state, receipt, OrganizationKinds.MaterialAdded, p.ItemId, p.RootName, [], OrganizationReducers.PathOf(state, p.ParentId));
                else if (state.Experiments.ContainsKey(p.ParentId))
                    OrganizationReducers.Add(state, receipt, OrganizationKinds.MaterialAdded, p.ItemId, p.RootName, [], [], p.ParentId);
                break;
            }
            case UploadActions.Withdraw:
            {
                var w = body.Deserialize<WithdrawUpload>(Json)!;
                if (state.Uploads.TryGetValue(w.ItemId, out var item) && !item.Withdrawn)
                {
                    item.Withdrawn = true;
                    item.WithdrawnBy = receipt.Actor;
                    item.WithdrawnAt = receipt.At;
                    Touch(state, item.ParentKind, item.ParentId, receipt);
                    RecordHistory(state, item, receipt, HistoryKinds.Withdrawn);
                    var inFolder = item.ParentKind == UploadParents.Folder;
                    OrganizationReducers.Add(state, receipt, OrganizationKinds.MaterialWithdrawn, item.ItemId, item.RootName,
                        item.FolderId is { } folderId ? OrganizationReducers.PathOf(state, folderId) : [], [], inFolder ? null : item.ParentId);
                }
                break;
            }
            case UploadActions.Move:
            {
                var m = body.Deserialize<MoveUpload>(Json)!;
                if (state.Uploads.TryGetValue(m.ItemId, out var moved))
                {
                    var from = moved.FolderId is { } source ? OrganizationReducers.PathOf(state, source) : [];
                    if (moved.ParentKind == UploadParents.Folder)
                    {
                        moved.StorageParentId ??= moved.ParentId;
                        moved.ParentId = m.FolderId;
                    }
                    else moved.ProjectFolderId = m.FolderId;
                    OrganizationReducers.Add(state, receipt, OrganizationKinds.MaterialMoved, moved.ItemId, moved.RootName, from,
                        OrganizationReducers.PathOf(state, m.FolderId), moved.ParentKind == UploadParents.Experiment ? moved.ParentId : null);
                }
                break;
            }
        }
    }

    private static void RecordHistory(ProjectScopeState state, UploadItem item, CommitRecord receipt, string kind)
    {
        if (item.ParentKind == UploadParents.Experiment && state.Experiments.TryGetValue(item.ParentId, out var record))
        {
            record.History.Add(new HistoryEvent(receipt.Seq, receipt.At, receipt.Actor, kind,
                [new FieldChange("fileName", null, item.RootName), new FieldChange("comment", null, item.Comment)]));
        }
    }

    // The attachment count is derived from the items, and the experiment is marked changed so the index refreshes it.
    private static void Touch(ProjectScopeState state, string parentKind, string parentId, CommitRecord receipt)
    {
        if (parentKind == UploadParents.Experiment && state.Experiments.TryGetValue(parentId, out var experiment))
        {
            experiment.AttachmentCount = state.Uploads.Values.Count(u => u.ParentKind == UploadParents.Experiment && u.ParentId == parentId && !u.Withdrawn);
            experiment.LastSeq = receipt.Seq;
        }
    }
}
