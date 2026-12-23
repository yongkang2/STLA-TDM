using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Runtime.Versioning;

namespace StlaTdm.Api;

public static class BrowserLauncher
{
    // A published bundle extracts its pages and settings to AppContext.BaseDirectory. A shortcut can start it from anywhere.
    public static void UseProgramDirectoryWhenPublished()
    {
        var environment = Environment.GetEnvironmentVariable("ASPNETCORE_ENVIRONMENT") ?? Environment.GetEnvironmentVariable("DOTNET_ENVIRONMENT");
        if (string.Equals(environment, "Development", StringComparison.OrdinalIgnoreCase)) return;
        if (File.Exists(Path.Combine(AppContext.BaseDirectory, "wwwroot", "index.html")))
        {
            Directory.SetCurrentDirectory(AppContext.BaseDirectory);
        }
    }

    [SupportedOSPlatform("windows")]
    public static void CreateDesktopShortcut(ILogger logger)
    {
        var target = Environment.ProcessPath;
        var desktop = Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
        if (target is null || desktop.Length == 0) return;

        try
        {
            var shellType = Type.GetTypeFromProgID("WScript.Shell", throwOnError: true)!;
            dynamic shell = Activator.CreateInstance(shellType)!;
            dynamic shortcut = shell.CreateShortcut(Path.Combine(desktop, "STLA-TDM.lnk"));
            if (string.Equals((string)shortcut.TargetPath, target, StringComparison.OrdinalIgnoreCase)) return;
            shortcut.TargetPath = target;
            shortcut.WorkingDirectory = Path.GetDirectoryName(target);
            shortcut.IconLocation = $"{target},0";
            shortcut.Save();
        }
        catch (Exception e) when (e is COMException or UnauthorizedAccessException)
        {
            logger.LogWarning(e, "Could not create the STLA-TDM desktop shortcut.");
        }
    }

    public static void Open(string? url)
    {
        if (string.IsNullOrWhiteSpace(url)) return;
        try
        {
            Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
        }
        catch (Exception e) when (e is InvalidOperationException or System.ComponentModel.Win32Exception)
        {
            ShowStartupMessage($"Open {url} in a browser to use STLA-TDM.\n请在浏览器中打开 {url} 以使用 STLA-TDM。");
        }
    }

    public static void ShowStartupMessage(string message)
    {
        Console.Error.WriteLine(message);
        if (OperatingSystem.IsWindows()) MessageBox(IntPtr.Zero, message, "STLA-TDM", 0x30);
    }

    public static bool ConfirmStartupAction(string message)
    {
        if (!OperatingSystem.IsWindows()) return false;
        const uint mbYesNoWarning = 0x00000004 | 0x00000030;
        const int idYes = 6;
        return MessageBox(IntPtr.Zero, message, "STLA-TDM", mbYesNoWarning) == idYes;
    }

    [DllImport("user32.dll", EntryPoint = "MessageBoxW", CharSet = CharSet.Unicode, ExactSpelling = true)]
    private static extern int MessageBox(IntPtr window, string text, string caption, uint type);
}
