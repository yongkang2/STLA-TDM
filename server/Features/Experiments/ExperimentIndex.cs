using System.Text;
using System.Text.Json;
using Microsoft.Data.Sqlite;
using StlaTdm.Api.Features.Catalog;
using StlaTdm.Api.Storage.Sqlite;

namespace StlaTdm.Api.Features.Experiments;

// SQL and queued registrations use the same displayed values, including empty cells.
public sealed class LedgerOptions(string key)
{
    public static readonly IReadOnlyDictionary<string, (string Sql, Func<ExperimentView, string> Value)> Columns =
        new Dictionary<string, (string, Func<ExperimentView, string>)>
        {
            ["vehicle"] = ("vin", row => row.Vin),
            ["name"] = ("name", row => row.Name),
            ["executor"] = ("member_name(executor_id)", row => row.ExecutorName),
            ["battery"] = ("coalesce(battery_config, '')", row => row.BatteryConfig ?? ""),
            ["validity"] = ("validity", row => row.Validity),
            ["files"] = ("cast(attachment_count as text)", row => row.AttachmentCount.ToString(System.Globalization.CultureInfo.InvariantCulture)),
            ["comment"] = ("coalesce(comment, '')", row => row.Comment ?? ""),
        };

    public string Key { get; } = key;
    public HashSet<string> Values { get; } = new(StringComparer.Ordinal);
}

public sealed record ExperimentQuery(
    string? CategoryId, string? Text, string? From, string? To, string? Validity, string? ExecutorId, string? Model,     int Page, int PageSize, string? TestName = null,
        string? Sort = null, bool Descending = false,
        IReadOnlyCollection<string>? RecordIds = null, IReadOnlyCollection<string>? Vehicles = null,
        string? Name = null, string? Submitter = null, string? Battery = null, bool? HasFiles = null,
        Dictionary<string, string[]>? Selections = null)
{
    public const int MaxPageSize = 100;

        // Column keys the ledger can sort by; anything else keeps the default newest-first order.
        public static readonly IReadOnlySet<string> SortKeys = new HashSet<string>
            { "vehicle", "name", "date", "executor", "battery", "validity", "files", "comment" };

    public ExperimentQuery Normalized() => this with
    {
        Page = Math.Max(1, Page),
        PageSize = Math.Clamp(PageSize <= 0 ? 25 : PageSize, 1, MaxPageSize),
    };

    // The same filters applied to a record that is not in the index yet (saved offline, waiting to sync).
    public bool Matches(string id, string submitter, string categoryId, ExperimentFields f, string validity, IReadOnlyCollection<string>? categories)
    {
        if (CategoryId is not null && !(categories?.Contains(categoryId) ?? categoryId == CategoryId)) return false;
        if (TestName is not null && TestDefinition.NameKey(f.Name) != TestDefinition.NameKey(TestName)) return false;
        if (Text is { Length: > 0 } t && !f.Vin.Contains(t, StringComparison.OrdinalIgnoreCase) &&
            (TestName is not null || !f.Name.Contains(t, StringComparison.OrdinalIgnoreCase))) return false;
        if (From is not null && string.CompareOrdinal(f.TestDate, From) < 0) return false;
        if (To is not null && string.CompareOrdinal(f.TestDate, To) > 0) return false;
        if (Validity is not null && validity != Validity) return false;
        if (ExecutorId is not null && f.ExecutorId != ExecutorId) return false;
        if (RecordIds is not null && !RecordIds.Contains(id)) return false;
        if (Vehicles is not null && !Vehicles.Contains(f.Vin)) return false;
        if (Name is not null && !f.Name.Contains(Name, StringComparison.OrdinalIgnoreCase)) return false;
        if (Submitter is not null && submitter != Submitter) return false;
        if (Battery is not null && !string.Equals(f.BatteryConfig, Battery, StringComparison.OrdinalIgnoreCase)) return false;
        if (HasFiles == true) return false; // Pending registrations have no published originals.
        return Model is not { Length: > 0 } m || f.VehicleModel.Contains(m, StringComparison.OrdinalIgnoreCase);
    }
}

// Local, rebuildable copy of the published tests so that filtering and paging never touch the shared drive.
public sealed class ExperimentIndex(StateDatabase database)
{
    public long Cursor(string projectId)
    {
        using var connection = database.OpenConnection();
        using var command = connection.CreateCommand();
        command.CommandText = "SELECT seq FROM scope_cursor WHERE scope = $scope";
        command.Parameters.AddWithValue("$scope", projectId);
        return command.ExecuteScalar() is long seq ? seq : 0;
    }

    // Folds the tests changed since the cursor into the index and moves the cursor, in one transaction.
    public void Apply(string projectId, long applied, IEnumerable<Experiment> changed)
    {
        using var connection = database.OpenConnection();
        using var transaction = connection.BeginTransaction();
        foreach (var e in changed)
        {
            using var command = connection.CreateCommand();
            command.Transaction = transaction;
            command.Parameters.AddWithValue("$p", projectId);
            command.Parameters.AddWithValue("$id", e.Id);
            if (e.Recycled is not null)
            {
                command.CommandText = "DELETE FROM experiment_index WHERE project_id = $p AND id = $id";
                command.ExecuteNonQuery();
                continue;
            }
            command.CommandText = """
                INSERT INTO experiment_index (project_id, id, category_id, name, test_date, vin, vehicle_model, executor_id, registered_by,
                    created_at, updated_at, validity, battery_config, comment, dataset, legacy_url, version, directory_name, attachment_count)
                VALUES ($p, $id, $cat, $name, $date, $vin, $model, $exec, $reg, $created, $updated, $validity, $battery, $comment, $dataset, $legacy, $version, $dir, $attachments)
                ON CONFLICT(project_id, id) DO UPDATE SET name = excluded.name, test_date = excluded.test_date, vin = excluded.vin,
                    vehicle_model = excluded.vehicle_model, executor_id = excluded.executor_id, updated_at = excluded.updated_at,
                    validity = excluded.validity, battery_config = excluded.battery_config, comment = excluded.comment,
                    dataset = excluded.dataset, legacy_url = excluded.legacy_url, version = excluded.version,
                    directory_name = excluded.directory_name, attachment_count = excluded.attachment_count
                """;
            command.Parameters.AddWithValue("$cat", e.CategoryId);
            command.Parameters.AddWithValue("$name", e.Name);
            command.Parameters.AddWithValue("$date", e.TestDate);
            command.Parameters.AddWithValue("$vin", e.Vin);
            command.Parameters.AddWithValue("$model", e.VehicleModel);
            command.Parameters.AddWithValue("$exec", e.ExecutorId);
            command.Parameters.AddWithValue("$reg", e.RegisteredBy);
            command.Parameters.AddWithValue("$created", e.CreatedAt.ToString("O"));
            command.Parameters.AddWithValue("$updated", e.UpdatedAt.ToString("O"));
            command.Parameters.AddWithValue("$validity", e.Validity);
            command.Parameters.AddWithValue("$battery", (object?)e.BatteryConfig ?? DBNull.Value);
            command.Parameters.AddWithValue("$comment", (object?)e.Comment ?? DBNull.Value);
            command.Parameters.AddWithValue("$dataset", (object?)e.Dataset ?? DBNull.Value);
            command.Parameters.AddWithValue("$legacy", (object?)e.LegacyUrl ?? DBNull.Value);
            command.Parameters.AddWithValue("$version", e.Version);
            command.Parameters.AddWithValue("$dir", e.DirectoryName);
            command.Parameters.AddWithValue("$attachments", e.AttachmentCount);
            command.ExecuteNonQuery();
        }

        using var cursor = connection.CreateCommand();
        cursor.Transaction = transaction;
        cursor.CommandText = "INSERT INTO scope_cursor (scope, seq) VALUES ($scope, $seq) ON CONFLICT(scope) DO UPDATE SET seq = excluded.seq";
        cursor.Parameters.AddWithValue("$scope", projectId);
        cursor.Parameters.AddWithValue("$seq", applied);
        cursor.ExecuteNonQuery();
        transaction.Commit();
    }

    public (List<Experiment> Rows, int Total) Query(string projectId, ExperimentQuery q,     IReadOnlyCollection<string>? categories, int skip, int take, IReadOnlyDictionary<string, string>? memberNames = null, LedgerOptions? options = null)
    {
        using var connection = database.OpenConnection();
            if (memberNames is not null)
                connection.CreateFunction<string, string>("member_name", id => memberNames.TryGetValue(id, out var name) ? name : id, isDeterministic: true);
        var where = new StringBuilder("project_id = $p");
        using var count = connection.CreateCommand();
        using var select = connection.CreateCommand();
        var parameters = new List<(string, object)> { ("$p", projectId) };

        if (q.CategoryId is not null)
        {
            var ids = categories is { Count: > 0 } ? categories : [q.CategoryId];
            where.Append(" AND category_id IN (").Append(string.Join(",", ids.Select((id, i) =>
            {
                parameters.Add(($"$c{i}", id));
                return $"$c{i}";
            }))).Append(')');
        }
        if (q.TestName is not null)
        {
            connection.CreateFunction<string, string>("test_name_key", TestDefinition.NameKey, isDeterministic: true);
            where.Append(" AND test_name_key(name) = $testNameKey");
            parameters.Add(("$testNameKey", TestDefinition.NameKey(q.TestName)));
        }
        if (q.Text is { Length: > 0 } text)
        {
            where.Append(q.TestName is not null
                ? " AND instr(lower(vin), lower($text)) > 0"
                : " AND (instr(lower(vin), lower($text)) > 0 OR instr(lower(name), lower($text)) > 0)");
            parameters.Add(("$text", text));
        }
        if (q.From is not null) { where.Append(" AND test_date >= $from"); parameters.Add(("$from", q.From)); }
        if (q.To is not null) { where.Append(" AND test_date <= $to"); parameters.Add(("$to", q.To)); }
        if (q.Validity is not null) { where.Append(" AND validity = $validity"); parameters.Add(("$validity", q.Validity)); }
        if (q.ExecutorId is not null) { where.Append(" AND executor_id = $exec"); parameters.Add(("$exec", q.ExecutorId)); }
        if (q.RecordIds is not null)
        {
            where.Append(" AND id IN (SELECT value FROM json_each($records))");
            parameters.Add(("$records", JsonSerializer.Serialize(q.RecordIds)));
        }
        if (q.Vehicles is not null)
        {
            where.Append(" AND vin IN (SELECT value FROM json_each($vehicles))");
            parameters.Add(("$vehicles", JsonSerializer.Serialize(q.Vehicles)));
        }
        if (q.Name is not null) { where.Append(" AND instr(lower(name), lower($name)) > 0"); parameters.Add(("$name", q.Name)); }
        if (q.Submitter is not null) { where.Append(" AND registered_by = $submitter"); parameters.Add(("$submitter", q.Submitter)); }
        if (q.Battery is not null) { where.Append(" AND battery_config = $battery COLLATE NOCASE"); parameters.Add(("$battery", q.Battery)); }
        if (q.HasFiles is not null) where.Append(q.HasFiles.Value ? " AND attachment_count > 0" : " AND attachment_count = 0");
        if (q.Model is { Length: > 0 } model)
        {
            where.Append(" AND instr(lower(vehicle_model), lower($model)) > 0");
            parameters.Add(("$model", model));
        }

        if (q.Selections is not null)
        {
            foreach (var (key, values) in q.Selections)
            {
                var parameter = "$selected" + parameters.Count;
                where.Append($" AND {LedgerOptions.Columns[key].Sql} IN (SELECT value FROM json_each({parameter}))");
                parameters.Add((parameter, JsonSerializer.Serialize(values)));
            }
        }

        count.CommandText = $"SELECT COUNT(*) FROM experiment_index WHERE {where}";
        select.CommandText = $"""
            SELECT id, category_id, name, test_date, vin, vehicle_model, executor_id, registered_by, created_at, updated_at, validity,
                   battery_config, comment, dataset, legacy_url, version, directory_name, attachment_count
            FROM experiment_index WHERE {where} ORDER BY {OrderBy(q, memberNames is not null)} LIMIT $take OFFSET $skip
            """;
        foreach (var (name, value) in parameters)
        {
            count.Parameters.AddWithValue(name, value);
            select.Parameters.AddWithValue(name, value);
        }
        if (options is not null)
        {
            select.CommandText = $"SELECT DISTINCT {LedgerOptions.Columns[options.Key].Sql} FROM experiment_index WHERE {where}";
            using var values = select.ExecuteReader();
            while (values.Read()) options.Values.Add(values.GetString(0));
            return ([], 0);
        }
        select.Parameters.AddWithValue("$take", take);
        select.Parameters.AddWithValue("$skip", skip);

        var total = Convert.ToInt32(count.ExecuteScalar());
        using var reader = select.ExecuteReader();
        var rows = new List<Experiment>();
        while (reader.Read())
        {
            rows.Add(Read(reader));
        }
        return (rows, total);
    }

    // Only fixed column expressions are ever interpolated; the key is looked up, never concatenated.
    private static string OrderBy(ExperimentQuery q, bool canSortByName)
    {
        var column = q.Sort switch
        {
            "vehicle" => "vin COLLATE NOCASE",
            "name" => "name COLLATE NOCASE",
            "date" => "test_date",
            "executor" => canSortByName ? "member_name(executor_id) COLLATE NOCASE" : "executor_id",
            "battery" => "COALESCE(battery_config, '') COLLATE NOCASE",
            "validity" => "validity",
            "files" => "attachment_count",
            "comment" => "COALESCE(comment, '') COLLATE NOCASE",
            _ => null,
        };
        if (column is null) return "test_date DESC, created_at DESC, id";
        var direction = q.Descending ? "DESC" : "ASC";
        // Same-day records keep a stable order that follows the requested direction.
        return q.Sort == "date" ? $"test_date {direction}, created_at {direction}, id" : $"{column} {direction}, test_date DESC, created_at DESC, id";
    }

    public Experiment? Find(string projectId, string id)
    {
        using var connection = database.OpenConnection();
        using var command = connection.CreateCommand();
        command.CommandText = """
            SELECT id, category_id, name, test_date, vin, vehicle_model, executor_id, registered_by, created_at, updated_at, validity,
                   battery_config, comment, dataset, legacy_url, version, directory_name, attachment_count
            FROM experiment_index WHERE project_id = $p AND id = $id
            """;
        command.Parameters.AddWithValue("$p", projectId);
        command.Parameters.AddWithValue("$id", id);
        using var reader = command.ExecuteReader();
        return reader.Read() ? Read(reader) : null;
    }

    private static Experiment Read(SqliteDataReader r) => new()
    {
        Id = r.GetString(0), CategoryId = r.GetString(1), Name = r.GetString(2), TestDate = r.GetString(3), Vin = r.GetString(4),
        VehicleModel = r.GetString(5), ExecutorId = r.GetString(6), RegisteredBy = r.GetString(7),
        CreatedAt = DateTimeOffset.Parse(r.GetString(8)), UpdatedAt = DateTimeOffset.Parse(r.GetString(9)), Validity = r.GetString(10),
        BatteryConfig = r.IsDBNull(11) ? null : r.GetString(11), Comment = r.IsDBNull(12) ? null : r.GetString(12),
        Dataset = r.IsDBNull(13) ? null : r.GetString(13), LegacyUrl = r.IsDBNull(14) ? null : r.GetString(14), Version = r.GetInt32(15), DirectoryName = r.GetString(16), AttachmentCount = r.GetInt32(17),
    };
}
