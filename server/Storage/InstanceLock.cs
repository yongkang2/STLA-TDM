namespace StlaTdm.Api.Storage;

// Exclusive handle in the fixed profile directory; the OS reclaims it when the process exits.
public sealed class InstanceLock : IDisposable
{
    private readonly FileStream _handle;

    private InstanceLock(FileStream handle) => _handle = handle;

    public static InstanceLock Acquire(string path)
    {
        try
        {
            var handle = new FileStream(path, FileMode.OpenOrCreate, FileAccess.ReadWrite, FileShare.None);
            return new InstanceLock(handle);
        }
        catch (IOException)
        {
            throw new StorageStartupException(
                "instance-running",
                "STLA-TDM is already running for this Windows user. Use the open instance, or close it before starting another.");
        }
    }

    public void Dispose() => _handle.Dispose();
}
