namespace StlaTdm.Api.Storage;

public sealed class StorageStartupException(string code, string message) : Exception(message)
{
    public string Code { get; } = code;
}
