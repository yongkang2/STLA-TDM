using System.Text.Json;
using StlaTdm.Api.Features.Catalog;
using StlaTdm.Api.Storage.SharedFolder;

namespace StlaTdm.Api.Features.Uploads;

public static class UploadActions
{
    public const string Publish = "upload.publish";
    public const string Withdraw = "upload.withdraw";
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
    public required string ExperimentId { get; init; }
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
    string ItemId, string ExperimentId, string Kind, string RootName, long ByteSize, int EntryCount,
    string ManifestDigest, string? Comment, string UploadedBy);

public sealed record WithdrawUpload(string ItemId);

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
                    ItemId = p.ItemId, ExperimentId = p.ExperimentId, Kind = p.Kind, RootName = p.RootName, ByteSize = p.ByteSize,
                    EntryCount = p.EntryCount, ManifestDigest = p.ManifestDigest, Comment = p.Comment, UploadedBy = p.UploadedBy,
                    UploadedAt = receipt.At,
                };
                Touch(state, p.ExperimentId, receipt);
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
                    Touch(state, item.ExperimentId, receipt);
                }
                break;
            }
        }
    }

    // The attachment count is derived from the items, and the experiment is marked changed so the index refreshes it.
    private static void Touch(ProjectScopeState state, string experimentId, CommitRecord receipt)
    {
        if (state.Experiments.TryGetValue(experimentId, out var experiment))
        {
            experiment.AttachmentCount = state.Uploads.Values.Count(u => u.ExperimentId == experimentId && !u.Withdrawn);
            experiment.LastSeq = receipt.Seq;
        }
    }
}
