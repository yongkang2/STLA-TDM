namespace StlaTdm.Api.Storage.SharedFolder;

public enum SharedFolderState
{
    NotConfigured,
    Checking,
    Connected,
    Disconnected,
    ReadOnly,
}

public sealed record ProbeResult(SharedFolderState State, string? Detail = null);

public static class SharedFolderProbe
{
    public const string ControlDirectoryName = ".stla-tdm";

    // Proves the share is reachable and that this Windows user can create, write, rename, and
    // same-volume-move files in the control directory, which is what publishing needs.
    public static ProbeResult Run(string sharedPath)
    {
        try
        {
            if (!Directory.Exists(sharedPath))
            {
                return new ProbeResult(SharedFolderState.Disconnected, "The folder was not found or cannot be reached.");
            }

            var probeDirectory = Path.Combine(sharedPath, ControlDirectoryName, ".probe-" + Guid.NewGuid().ToString("N"));
            Directory.CreateDirectory(probeDirectory);
            try
            {
                var first = Path.Combine(probeDirectory, "a.tmp");
                var renamed = Path.Combine(probeDirectory, "b.tmp");
                var nested = Path.Combine(probeDirectory, "nested");
                File.WriteAllText(first, "probe");
                File.Move(first, renamed);
                Directory.CreateDirectory(nested);
                File.Move(renamed, Path.Combine(nested, "c.tmp"));
                return File.ReadAllText(Path.Combine(nested, "c.tmp")) == "probe"
                    ? new ProbeResult(SharedFolderState.Connected)
                    : new ProbeResult(SharedFolderState.Disconnected, "The probe file could not be read back.");
            }
            finally
            {
                TryDelete(probeDirectory);
            }
        }
        catch (UnauthorizedAccessException e)
        {
            return new ProbeResult(SharedFolderState.ReadOnly, e.Message);
        }
        catch (IOException e)
        {
            return new ProbeResult(SharedFolderState.Disconnected, e.Message);
        }
    }

    private static void TryDelete(string directory)
    {
        try
        {
            Directory.Delete(directory, recursive: true);
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
            // A leftover probe directory is harmless and is retried by the next check.
        }
    }
}
