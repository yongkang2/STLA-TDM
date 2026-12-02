using StlaTdm.Api.Features.Experiments;
using StlaTdm.Api.Features.Uploads;

namespace StlaTdm.Api.Features.Search;

public static class SearchSources
{
    public const string Record = "record";
    public const string Folder = "folder";
}

// One matching original or material with the context it opens in: the record it belongs to, or its project folder path.
public sealed record SearchFile(
    UploadItemView Item, string Source, string? RecordId, string? Vin, string? TestName, string? TestDate,
    string? FolderId, List<string> FolderPath, List<string> Matches);

public sealed record SearchPage<T>(List<T> Items, int Total, int Page, int PageSize);

// Test records and project files are separate groups, each with its own total and page.
public sealed record SearchResult(string Query, bool Stale, SearchPage<ExperimentView> Records, SearchPage<SearchFile> Files);
