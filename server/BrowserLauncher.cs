using System.Diagnostics;

namespace StlaTdm.Api;

public static class BrowserLauncher
{
    // The pages and settings of a published package sit in the program directory. Started from a shortcut whose working
    // directory is somewhere else, the program would not find them, so the working directory is moved there. Development
    // runs (and the tests) keep theirs.
    public static void UseProgramDirectoryWhenPublished()
    {
        var environment = Environment.GetEnvironmentVariable("ASPNETCORE_ENVIRONMENT") ?? Environment.GetEnvironmentVariable("DOTNET_ENVIRONMENT");
        if (string.Equals(environment, "Development", StringComparison.OrdinalIgnoreCase)) return;
        if (File.Exists(Path.Combine(AppContext.BaseDirectory, "wwwroot", "index.html")))
        {
            Directory.SetCurrentDirectory(AppContext.BaseDirectory);
        }
    }

    // Opens the page in the person's default browser. Failing to do so is not a problem: the address is on the console.
    public static void Open(string? url)
    {
        if (string.IsNullOrWhiteSpace(url)) return;
        try
        {
            Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
        }
        catch (Exception e) when (e is InvalidOperationException or System.ComponentModel.Win32Exception)
        {
            Console.Error.WriteLine($"Open {url} in a browser to use STLA-TDM.");
        }
    }
}