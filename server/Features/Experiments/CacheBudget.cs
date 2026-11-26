using System.Collections.Concurrent;
using StlaTdm.Api.Storage;
using StlaTdm.Api.Storage.Sqlite;

namespace StlaTdm.Api.Features.Experiments;

public sealed record CacheProject(string ProjectId, long Bytes, int Tests, DateTimeOffset? LastAccess);

// What the program keeps on this computer, counted by kind. Only the index is rebuildable and subject to the budget;
// drafts and queued changes must never be dropped. Originals are streamed to the browser and never stored here.
public sealed record CacheReport(
    long BudgetBytes, long IndexBytes, bool OverBudget, List<CacheProject> Projects, long DraftBytes, long DatabaseFileBytes);

// Keeps the rebuildable index of published tests within a disk budget (100 MB by default). When a refresh pushes the total
// over it, the projects used longest ago are dropped, never the one being used and never a project a request is using now.
// A dropped project is rebuilt from the shared drive the next time it is opened; drafts and queued changes live elsewhere.
public sealed class CacheBudget(StateDatabase database, DataPaths paths, TimeProvider time, IConfiguration configuration)
{
    public const long DefaultBudgetBytes = 100L * 1024 * 1024;

    // What a row costs beyond its text: the row header and its entries in the two secondary indexes.
    private const int RowOverheadBytes = 160;

    private readonly ConcurrentDictionary<string, int> _inUse = new();

    public long BudgetBytes { get; set; } = configuration.GetValue("Cache:IndexBudgetBytes", DefaultBudgetBytes);

    // Marks a project as being used by a request until the scope is disposed, so it is not dropped meanwhile.
    public IDisposable Use(string projectId)
    {
        _inUse.AddOrUpdate(projectId, 1, (_, n) => n + 1);
        return new Release(this, projectId);
    }

    private sealed class Release(CacheBudget owner, string projectId) : IDisposable
    {
        private int _done;

        public void Dispose()
        {
            if (Interlocked.Exchange(ref _done, 1) == 0) owner._inUse.AddOrUpdate(projectId, 0, (_, n) => Math.Max(0, n - 1));
        }
    }

    public void Touch(string projectId)
    {
        using var connection = database.OpenConnection();
        using var command = connection.CreateCommand();
        command.CommandText = "UPDATE scope_cursor SET last_access = $at WHERE scope = $scope";
        command.Parameters.AddWithValue("$at", time.GetUtcNow().ToString("O"));
        command.Parameters.AddWithValue("$scope", projectId);
        command.ExecuteNonQuery();
    }

    // Measures the project's rows again; called when rows were added or changed.
    public void Recount(string projectId)
    {
        using var connection = database.OpenConnection();
        using var command = connection.CreateCommand();
        command.CommandText = $"""
            UPDATE scope_cursor SET
                tests = (SELECT COUNT(*) FROM experiment_index WHERE project_id = $scope),
                approx_bytes = (SELECT COALESCE(SUM(length(id) + length(category_id) + length(name) + length(test_date) + length(vin) + length(vehicle_model)
                        + length(executor_id) + length(registered_by) + length(created_at) + length(updated_at) + length(validity) + length(directory_name)
                        + COALESCE(length(battery_config), 0) + COALESCE(length(comment), 0) + COALESCE(length(dataset), 0) + COALESCE(length(legacy_url), 0)
                        + {RowOverheadBytes}), 0) FROM experiment_index WHERE project_id = $scope)
            WHERE scope = $scope
            """;
        command.Parameters.AddWithValue("$scope", projectId);
        command.ExecuteNonQuery();
    }

    // Drops the least recently used projects until the index fits the budget. Returns the projects dropped.
    public List<string> Enforce(string keepProjectId)
    {
        var dropped = new List<string>();
        using var connection = database.OpenConnection();
        long Total()
        {
            using var sum = connection.CreateCommand();
            sum.CommandText = "SELECT COALESCE(SUM(approx_bytes), 0) FROM scope_cursor";
            return Convert.ToInt64(sum.ExecuteScalar());
        }

        var total = Total();
        if (total <= BudgetBytes) return dropped;
        var candidates = new List<(string Scope, long Bytes)>();
        using (var list = connection.CreateCommand())
        {
            list.CommandText = "SELECT scope, approx_bytes FROM scope_cursor WHERE scope <> $keep ORDER BY last_access, scope";
            list.Parameters.AddWithValue("$keep", keepProjectId);
            using var reader = list.ExecuteReader();
            while (reader.Read()) candidates.Add((reader.GetString(0), reader.GetInt64(1)));
        }

        foreach (var (scope, bytes) in candidates)
        {
            if (total <= BudgetBytes) break;
            if (_inUse.TryGetValue(scope, out var users) && users > 0) continue;
            using var transaction = connection.BeginTransaction();
            foreach (var sql in new[] { "DELETE FROM experiment_index WHERE project_id = $scope", "DELETE FROM scope_cursor WHERE scope = $scope" })
            {
                using var delete = connection.CreateCommand();
                delete.Transaction = transaction;
                delete.CommandText = sql;
                delete.Parameters.AddWithValue("$scope", scope);
                delete.ExecuteNonQuery();
            }
            transaction.Commit();
            total -= bytes;
            dropped.Add(scope);
        }
        return dropped;
    }

    public CacheReport Report()
    {
        using var connection = database.OpenConnection();
        var projects = new List<CacheProject>();
        using (var command = connection.CreateCommand())
        {
            command.CommandText = "SELECT scope, approx_bytes, tests, last_access FROM scope_cursor ORDER BY last_access DESC, scope";
            using var reader = command.ExecuteReader();
            while (reader.Read())
            {
                projects.Add(new CacheProject(reader.GetString(0), reader.GetInt64(1), reader.GetInt32(2),
                    reader.GetString(3) is { Length: > 0 } at ? DateTimeOffset.Parse(at) : null));
            }
        }
        using var drafts = connection.CreateCommand();
        drafts.CommandText = "SELECT COALESCE((SELECT SUM(length(payload)) FROM outbox), 0) + COALESCE((SELECT SUM(length(payload)) FROM draft), 0)";
        var index = projects.Sum(p => p.Bytes);
        return new CacheReport(BudgetBytes, index, index > BudgetBytes, projects, Convert.ToInt64(drafts.ExecuteScalar()), FileBytes(paths.StateDatabase));
    }

    // The database file and its write-ahead log; a file keeps its high-water size until it is compacted.
    private static long FileBytes(string path) =>
        new[] { path, path + "-wal", path + "-shm" }.Where(File.Exists).Sum(f => new FileInfo(f).Length);
}
