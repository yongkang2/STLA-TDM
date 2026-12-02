using System.Globalization;
using System.Text.Json;
using System.Text.RegularExpressions;
using StlaTdm.Api.Features.Catalog;
using StlaTdm.Api.Storage.SharedFolder;

namespace StlaTdm.Api.Features.Experiments;

public static class ExperimentActions
{
    public const string Create = "experiment.create";
    public const string Update = "experiment.update";
    public const string Validity = "experiment.validity";
}

public static class Validities
{
    public const string Pending = "pending";
    public const string Valid = "valid";
    public const string Invalid = "invalid";

    public static bool IsKnown(string? value) => value is Pending or Valid or Invalid;
}

public sealed class Experiment
{
    public required string Id { get; init; }
    public required string CategoryId { get; init; }
    public string? TestId { get; init; }
    public required string RegisteredBy { get; init; }
    public required DateTimeOffset CreatedAt { get; init; }
    public required string Name { get; set; }
    public required string TestDate { get; set; }
    public required string Vin { get; set; }
    public required string VehicleModel { get; set; }
    public required string ExecutorId { get; set; }
    public string Validity { get; set; } = Validities.Pending;
    public string? BatteryConfig { get; set; }
    public string? Comment { get; set; }
    public string? Dataset { get; set; }
    public string? LegacyUrl { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }
    public int Version { get; set; } = 1;
    public long LastSeq { get; set; }
    public string DirectoryName { get; set; } = "";
    public int AttachmentCount { get; set; }
}

// The editable registration fields. Every edit sends the full set, so an optional field can be cleared.
// Name (the test name) and Vin (the vehicle identifier, a short team ID or a full VIN) are required; an empty TestDate,
// VehicleModel or ExecutorId means "not provided", and the optional text fields are stored as null when blank.
public sealed record ExperimentFields(
    string Name = "", string TestDate = "", string Vin = "", string VehicleModel = "", string ExecutorId = "",
    string? BatteryConfig = null, string? Comment = null, string? Dataset = null, string? LegacyUrl = null);

// An empty CategoryId is a direct project entry that belongs to no legacy category.
public sealed record CreateExperiment(string Id, string CategoryId, string RegisteredBy, string? Validity, ExperimentFields Fields, string? TestId = null);

public sealed record UpdateExperiment(string Id, int BaseVersion, ExperimentFields Fields);

public sealed record SetValidity(string Id, int BaseVersion, string Validity);

public static partial class ExperimentRules
{
    [GeneratedRegex(@"^[A-Za-z0-9._-]{1,32}$")]
    private static partial Regex VinPattern();

    // Returns the name of the first invalid field, or null when every field is acceptable.
    public static string? FirstInvalidField(ExperimentFields f)
    {
        if (f.Name.Trim().Length is < 1 or > 200) return "name";
        if (f.TestDate.Length > 0 && !DateOnly.TryParseExact(f.TestDate, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out _)) return "testDate";
        if (!VinPattern().IsMatch(f.Vin.Trim())) return "vin";
        if (f.VehicleModel.Length > 100) return "vehicleModel";
        if (f.BatteryConfig?.Length > 200) return "batteryConfig";
        if (f.Comment?.Length > 2000) return "comment";
        if (f.Dataset?.Length > 200) return "dataset";
        if (f.LegacyUrl?.Length > 2000) return "legacyUrl";
        return null;
    }

    public static ExperimentFields Normalize(ExperimentFields f) => f with
    {
        Name = (f.Name ?? "").Trim(),
        TestDate = (f.TestDate ?? "").Trim(),
        Vin = (f.Vin ?? "").Trim().ToUpperInvariant(),
        VehicleModel = (f.VehicleModel ?? "").Trim(),
        ExecutorId = (f.ExecutorId ?? "").Trim(),
        BatteryConfig = Blank(f.BatteryConfig),
        Comment = Blank(f.Comment),
        Dataset = Blank(f.Dataset),
        LegacyUrl = Blank(f.LegacyUrl),
    };

    private static string? Blank(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}

public static class ExperimentReducers
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public static void Apply(ProjectScopeState state, CommitRecord receipt, JsonElement body)
    {
        switch (receipt.Action)
        {
            case ExperimentActions.Create:
            {
                var c = body.Deserialize<CreateExperiment>(Json)!;
                var e = new Experiment
                {
                    Id = c.Id, CategoryId = c.CategoryId, TestId = c.TestId, RegisteredBy = c.RegisteredBy, CreatedAt = receipt.At,
                    Name = c.Fields.Name, TestDate = c.Fields.TestDate, Vin = c.Fields.Vin, VehicleModel = c.Fields.VehicleModel,
                    ExecutorId = c.Fields.ExecutorId, Validity = c.Validity ?? Validities.Pending, UpdatedAt = receipt.At,
                };
                Assign(e, c.Fields);
                e.LastSeq = receipt.Seq;
                e.DirectoryName = $"{(c.Fields.TestDate.Length > 0 ? c.Fields.TestDate.Replace("-", "") : "undated")}-{c.Id[..8]}";
                state.Experiments[c.Id] = e;
                state.IndexRecord(e.CategoryId, e.Name);
                break;
            }
            case ExperimentActions.Update:
            {
                var u = body.Deserialize<UpdateExperiment>(Json)!;
                if (state.Experiments.TryGetValue(u.Id, out var e))
                {
                    var previousName = e.Name;
                    Assign(e, e.TestId is null ? u.Fields : u.Fields with { Name = e.Name });
                    if (previousName != e.Name) state.IndexRecord(e.CategoryId, e.Name, previousName);
                    e.UpdatedAt = receipt.At;
                    e.LastSeq = receipt.Seq;
                    e.Version++;
                }
                break;
            }
            case ExperimentActions.Validity:
            {
                var v = body.Deserialize<SetValidity>(Json)!;
                if (state.Experiments.TryGetValue(v.Id, out var e))
                {
                    e.Validity = v.Validity;
                    e.UpdatedAt = receipt.At;
                    e.LastSeq = receipt.Seq;
                    e.Version++;
                }
                break;
            }
        }
    }

    private static void Assign(Experiment e, ExperimentFields f)
    {
        e.Name = f.Name;
        e.TestDate = f.TestDate;
        e.Vin = f.Vin;
        e.VehicleModel = f.VehicleModel;
        e.ExecutorId = f.ExecutorId;
        e.BatteryConfig = f.BatteryConfig;
        e.Comment = f.Comment;
        e.Dataset = f.Dataset;
        e.LegacyUrl = f.LegacyUrl;
    }
}
