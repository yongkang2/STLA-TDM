using System.Security.Claims;
using Microsoft.AspNetCore.Routing;
using Microsoft.Data.Sqlite;
using StlaTdm.Api.Storage;

namespace StlaTdm.Api.Features.Identity;

public sealed record ActivityEntry(string OccurredAt, string Action, int Status);

public sealed class LocalActivity(StorageContext storage, TimeProvider time, ILogger<LocalActivity> logger)
{
    internal static readonly object LoginAccount = new();
    private const int MaxEntries = 2000;
    private string Cutoff => time.GetUtcNow().AddDays(-90).ToString("O");

    private void Record(string account, string action, int status)
    {
        try
        {
            using var connection = storage.Database.OpenConnection();
            using var command = connection.CreateCommand();
            command.CommandText = """
                INSERT INTO local_activity(account_id, occurred_at, action, status) VALUES ($account, $now, $action, $status);
                DELETE FROM local_activity
                WHERE occurred_at < $cutoff OR id <= (SELECT id FROM local_activity ORDER BY id DESC LIMIT 1 OFFSET $limit);
                """;
            command.Parameters.AddWithValue("$account", account);
            command.Parameters.AddWithValue("$now", time.GetUtcNow().ToString("O"));
            command.Parameters.AddWithValue("$action", action);
            command.Parameters.AddWithValue("$status", status);
            command.Parameters.AddWithValue("$cutoff", Cutoff);
            command.Parameters.AddWithValue("$limit", MaxEntries);
            command.ExecuteNonQuery();
        }
        catch (SqliteException error)
        {
            logger.LogWarning("Local activity could not be saved (SQLite {Code}).", error.SqliteErrorCode);
        }
    }

    private List<ActivityEntry> Read(string account)
    {
        using var connection = storage.Database.OpenConnection();
        using var command = connection.CreateCommand();
        command.CommandText = """
            SELECT occurred_at, action, status FROM local_activity WHERE account_id = $account AND occurred_at >= $cutoff
            ORDER BY id DESC LIMIT 100
            """;
        command.Parameters.AddWithValue("$account", account);
        command.Parameters.AddWithValue("$cutoff", Cutoff);
        using var reader = command.ExecuteReader();
        var rows = new List<ActivityEntry>();
        while (reader.Read()) rows.Add(new(reader.GetString(0), reader.GetString(1), reader.GetInt32(2)));
        return rows;
    }

    public static void MapLocalActivity(WebApplication app)
    {
        app.Use(async (context, next) =>
        {
            var route = (context.GetEndpoint() as RouteEndpoint)?.RoutePattern.RawText;
            var action = route switch
            {
                "/api/session/login" => "login",
                "/api/session/logout" => "logout",
                "/api/maintenance/backup" when HttpMethods.IsPost(context.Request.Method) => "backup",
                "/api/projects/{projectId}/experiments/query" when context.Request.Query.ContainsKey("columns") => "export",
                "/api/projects/{projectId}/uploads/{itemId}/download" =>
                    context.Request.Query["preview"] == "true" ? "preview" : "download",
                "/api/projects/{projectId}/uploads/batch-download" when context.Request.Query["check"] != "true" => "download",
                "/api/projects/{projectId}/experiments/export" => "export",
                "/api/projects/{projectId}/maintenance/consistency" => "consistency",
                _ => null,
            };
            if (action is null)
            {
                await next(context);
                return;
            }
            var account = context.User.FindFirstValue(ClaimTypes.NameIdentifier);
            await next(context);
            if (action == "login") account = context.Items[LoginAccount] as string;
            if (account is not null && !context.RequestAborted.IsCancellationRequested)
                context.RequestServices.GetRequiredService<LocalActivity>().Record(account, action, context.Response.StatusCode);
        });
        app.MapGet("/api/account/activity", (HttpContext context, LocalActivity activity) =>
            Results.Json(activity.Read(context.User.FindFirstValue(ClaimTypes.NameIdentifier)!)));
    }
}
