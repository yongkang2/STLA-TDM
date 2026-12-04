using System.Security.Cryptography;
using System.Text;
using StlaTdm.Api.Features.Uploads;

namespace StlaTdm.Api.Features.Catalog;

public static class TestDataFolder
{
    public static string OperationId(string projectId) => Convert.ToHexStringLower(
        SHA256.HashData(Encoding.UTF8.GetBytes("test-data-folder\0" + projectId)).AsSpan(0, 16));
    public static string CandidateOperationId(string projectId, string payload) => Convert.ToHexStringLower(
        SHA256.HashData(Encoding.UTF8.GetBytes("test-data-folder-candidate\0" + projectId + "\0" + payload)).AsSpan(0, 16));
    public static string Id(string projectId) => Guid.ParseExact(OperationId(projectId), "N").ToString("D");
    public static string? Location(string projectId, UploadItem item) => item.FolderId
        ?? (item.ParentKind == UploadParents.Experiment ? Id(projectId) : null);
}
