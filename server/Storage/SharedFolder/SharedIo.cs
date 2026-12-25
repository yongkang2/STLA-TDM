namespace StlaTdm.Api.Storage.SharedFolder;

public sealed class SharedFolderException(string code, string message) : Exception(message)
{
    public string Code { get; } = code;
}

// Runs blocking shared-drive file work off the request thread within a time budget; SMB calls can hang.
// A bounded semaphore prevents hung SMB operations from exhausting the thread pool under load.
public static class SharedIo
{
    public static readonly TimeSpan DefaultBudget = TimeSpan.FromSeconds(10);
    private const int MaxConcurrency = 32;
    private static readonly SemaphoreSlim ConcurrencyGate = new(MaxConcurrency, MaxConcurrency);

    public static async Task<T> RunAsync<T>(Func<T> work, TimeSpan? budget = null)
    {
        var effectiveBudget = budget ?? DefaultBudget;
        var acquired = await ConcurrencyGate.WaitAsync(effectiveBudget);
        if (!acquired)
        {
            throw new SharedFolderException(ErrorCodes.SharedDisconnected, "The shared folder did not answer in time.");
        }

        try
        {
            return await Task.Run(() =>
            {
                try
                {
                    return work();
                }
                finally
                {
                    ConcurrencyGate.Release();
                }
            }).WaitAsync(effectiveBudget);
        }
        catch (TimeoutException)
        {
            throw new SharedFolderException(ErrorCodes.SharedDisconnected, "The shared folder did not answer in time.");
        }
        catch (UnauthorizedAccessException e)
        {
            throw new SharedFolderException(ErrorCodes.SharedPermissionDenied, e.Message);
        }
        catch (IOException e)
        {
            throw new SharedFolderException(ErrorCodes.SharedDisconnected, e.Message);
        }
    }

    public static Task RunAsync(Action work, TimeSpan? budget = null) =>
        RunAsync(() =>
        {
            work();
            return true;
        }, budget);
}
