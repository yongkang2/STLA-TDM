namespace StlaTdm.Api.Storage;

public sealed record StorageOptions(string? DataDir = null, string? ProfileDir = null, string? WindowsSid = null)
{
    public const string DataDirEnvironmentVariable = "STLA_TDM_DATA_DIR";

    public static StorageOptions From(IConfiguration configuration) => new(
        Blank(configuration["Storage:DataDir"]) ?? Blank(Environment.GetEnvironmentVariable(DataDirEnvironmentVariable)),
        Blank(configuration["Storage:ProfileDir"]));

    private static string? Blank(string? value) => string.IsNullOrWhiteSpace(value) ? null : value;
}
