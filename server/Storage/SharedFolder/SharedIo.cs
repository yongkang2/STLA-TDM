namespace StlaTdm.Api.Storage.SharedFolder;

public sealed class SharedFolderException(string code, string message) : Exception(message)
{
    public string Code { get; } = code;
}

// Runs blocking shared-drive file work off the request thread within a time budget; SMB calls can hang.
public static class SharedIo
{
    public static readonly TimeSpan DefaultBudget = TimeSpan.FromSeconds(10);

    public static async Task<T> RunAsync<T>(Func<T> work, TimeSpan? budget = null)
    {
        try
        {
            return await Task.Run(work).WaitAsync(budget ?? DefaultBudget);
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
