namespace StlaTdm.Api.Features.Uploads;

public sealed record SourceEntry(string Path, string Kind, long Size, long? LastModified = null)
{
    [System.Text.Json.Serialization.JsonIgnore]
    public ExpectedEntry Expected => new(Path, Kind, Size);
}

public sealed record UploadStart(string ItemId, string[] MissingDirectories);

internal static class UploadSource
{
    private static UploadException Changed() => new(ErrorCodes.UploadSourceChanged, "Select the original upload source.");

    public static void Validate(string kind, List<SourceEntry>? source)
    {
        if (source is null) return;
        if (kind == "file" && source.Count != 1) throw Changed();
        var paths = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var entry in source)
        {
            if (entry is null || entry.Path is null || entry.Kind is not ("file" or "directory") ||
                entry.Size < 0 || (entry.Kind == "directory" && entry.Size != 0) ||
                (kind == "file" ? entry.Kind != "file" || entry.Path != "" : entry.Path == "") ||
                UploadPaths.Segments(entry.Path) is null || !paths.Add(entry.Path))
                throw new UploadException(ErrorCodes.PathInvalid, "Invalid source entry.", "source");
        }
    }

    public static UploadStart Resume(UploadSession session, string project, string parentKind, string parentId,
        string name, string kind, List<SourceEntry>? selected, UploadStore store)
    {
        if (session.ProjectId != project || session.ParentKind != parentKind || session.ParentId != parentId ||
            session.RootName != name || session.Kind != kind) throw Changed();

        var original = store.Source(session.ItemId);
        if (selected is null)
        {
            if (original is not null) throw Changed();
            return new(session.ItemId, []);
        }
        var entries = original ?? store.Entries(session.ItemId)
            .Select(e => new SourceEntry(e.RelPath, e.EntryKind, e.Size)).ToList();
        var selectedPaths = selected.ToDictionary(e => e.Path);
        var missing = new List<string>();
        foreach (var entry in entries)
        {
            if (!selectedPaths.Remove(entry.Path, out var match))
            {
                if (entry.Kind != "directory") throw Changed();
                missing.Add(entry.Path);
            }
            else if (entry.Expected != match.Expected ||
                (entry.LastModified.HasValue && entry.LastModified != match.LastModified)) throw Changed();
        }
        // Legacy sessions have no record of files that had not yet reached staging.
        if (original is not null && selectedPaths.Count != 0) throw Changed();
        return new(session.ItemId, missing.ToArray());
    }
}
