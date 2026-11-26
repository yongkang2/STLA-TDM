namespace StlaTdm.Api.Storage;

// 固定配置目录中的独占句柄；进程退出时由操作系统收回。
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
                "STLA-TDM 已在此 Windows 用户下运行。请使用已打开的实例，或先关闭它再启动。");
        }
    }

    public void Dispose() => _handle.Dispose();
}
