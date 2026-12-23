using System.Text;
using System.Text.Json;

namespace StlaTdm.Api.Storage;

public sealed record InstanceOwner(int Pid, string Version, string? Url, string? Executable);

// Exclusive write handle in the fixed profile directory; the OS reclaims it when the process exits.
// Shared read access lets a newer launch or stop script inspect which PID/version/URL owns the lock.
public sealed class InstanceLock : IDisposable
{
    private readonly FileStream _handle;
    private readonly Lock _sync = new();
    private InstanceOwner _owner;

    private InstanceLock(FileStream handle, InstanceOwner owner)
    {
        _handle = handle;
        _owner = owner;
    }

    public static InstanceLock Acquire(string path)
    {
        FileStream handle;
        try
        {
            handle = new FileStream(path, FileMode.OpenOrCreate, FileAccess.ReadWrite, FileShare.Read);
        }
        catch (IOException)
        {
            throw new StorageStartupException(
                "instance-running",
                "STLA-TDM is already running for this Windows user. Use the open instance, or close it before starting another.");
        }

        var owner = new InstanceOwner(Environment.ProcessId, AppInfo.Version, null, Environment.ProcessPath);
        var instanceLock = new InstanceLock(handle, owner);
        instanceLock.WriteOwner(owner);
        return instanceLock;
    }

    public void UpdateUrl(string? url)
    {
        if (string.IsNullOrWhiteSpace(url)) return;
        lock (_sync)
        {
            _owner = _owner with { Url = url };
            WriteOwnerUnlocked(_owner);
        }
    }

    public static InstanceOwner? TryReadOwner(string path)
    {
        try
        {
            if (!File.Exists(path)) return null;
            using var stream = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite);
            if (stream.Length == 0) return null;
            return JsonSerializer.Deserialize<InstanceOwner>(stream);
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException or JsonException)
        {
            return null;
        }
    }

    private void WriteOwner(InstanceOwner owner)
    {
        lock (_sync) WriteOwnerUnlocked(owner);
    }

    private void WriteOwnerUnlocked(InstanceOwner owner)
    {
        try
        {
            var bytes = Encoding.UTF8.GetBytes(JsonSerializer.Serialize(owner));
            _handle.SetLength(0);
            _handle.Position = 0;
            _handle.Write(bytes, 0, bytes.Length);
            _handle.Flush();
        }
        catch (IOException)
        {
            // Lock ownership is enforced by the OS handle; metadata is best-effort.
        }
    }

    public void Dispose() => _handle.Dispose();
}
