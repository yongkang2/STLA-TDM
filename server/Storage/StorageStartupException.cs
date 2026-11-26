namespace StlaTdm.Api.Storage;

public sealed class StorageStartupException(string code, string message, Exception? inner = null) : Exception(message, inner)
{
    public string Code { get; } = code;
}
