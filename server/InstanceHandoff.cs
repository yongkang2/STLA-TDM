using System.Diagnostics;
using System.Text.Json;
using StlaTdm.Api.Storage;

namespace StlaTdm.Api;

public enum HandoffOutcome
{
    RetryStartup,
    AlreadyHandled,
}

public static class InstanceHandoff
{
    private static readonly JsonSerializerOptions HealthJson = new() { PropertyNameCaseInsensitive = true };

    public static async Task<HandoffOutcome> HandleAsync(
        string currentVersion,
        string? configuredUrl,
        string lockPath,
        bool openBrowser,
        Func<InstanceOwner?>? readOwner = null,
        Func<string, Task<HealthResponse?>>? probeHealth = null,
        Action<string>? openUrl = null,
        Func<string, bool>? confirm = null,
        Action<string>? showMessage = null,
        Func<int?, bool>? stopRunning = null)
    {
        if (!openBrowser) return HandoffOutcome.AlreadyHandled;

        readOwner ??= () => InstanceLock.TryReadOwner(lockPath);
        probeHealth ??= ProbeHealthAsync;
        openUrl ??= BrowserLauncher.Open;
        confirm ??= BrowserLauncher.ConfirmStartupAction;
        showMessage ??= BrowserLauncher.ShowStartupMessage;
        stopRunning ??= StopRunningInstance;

        var owner = readOwner();
        var targetUrl = !string.IsNullOrWhiteSpace(owner?.Url) ? owner.Url : configuredUrl;
        HealthResponse? health = null;
        if (!string.IsNullOrWhiteSpace(targetUrl))
        {
            health = await probeHealth(targetUrl);
        }

        var runningVersion = string.Equals(health?.Product, StorageContext.ProductId, StringComparison.Ordinal)
            ? health!.Version
            : owner?.Version;

        if (!string.IsNullOrWhiteSpace(runningVersion) &&
            string.Equals(runningVersion, currentVersion, StringComparison.OrdinalIgnoreCase) &&
            !string.IsNullOrWhiteSpace(targetUrl))
        {
            openUrl(targetUrl);
            return HandoffOutcome.AlreadyHandled;
        }

        var prompt = !string.IsNullOrWhiteSpace(runningVersion)
            ? $"STLA-TDM {runningVersion} is already running, and you opened {currentVersion}.\n" +
              $"Finish any active uploads or downloads, then choose Yes to close {runningVersion} and start {currentVersion}.\n\n" +
              $"当前正在运行 STLA-TDM {runningVersion}，你打开的是 {currentVersion}。\n" +
              $"请先确认没有正在进行的上传或下载，然后点击「是」关闭旧版本并立即启动 {currentVersion}。"
            : $"Another STLA-TDM instance is using this profile.\n" +
              $"Finish any active uploads or downloads, then choose Yes to close it and start STLA-TDM {currentVersion}.\n\n" +
              $"另一个 STLA-TDM 实例正在使用当前配置目录。\n" +
              $"请先确认没有正在进行的上传或下载，然后点击「是」关闭它并启动 STLA-TDM {currentVersion}。";

        if (!confirm(prompt)) return HandoffOutcome.AlreadyHandled;

        if (stopRunning(owner?.Pid)) return HandoffOutcome.RetryStartup;

        showMessage(
            "Could not stop the running STLA-TDM instance automatically. End STLA-TDM.exe in Task Manager and start this version again.\n" +
            "无法自动关闭正在运行的 STLA-TDM 实例。请在任务管理器中结束 STLA-TDM.exe 后重新启动当前版本。");
        return HandoffOutcome.AlreadyHandled;
    }

    public static async Task<HealthResponse?> ProbeHealthAsync(string baseUrl)
    {
        try
        {
            using var client = new HttpClient { Timeout = TimeSpan.FromSeconds(2) };
            var url = baseUrl.TrimEnd('/') + "/api/health";
            using var response = await client.GetAsync(url);
            if (!response.IsSuccessStatusCode) return null;
            var json = await response.Content.ReadAsStringAsync();
            return JsonSerializer.Deserialize<HealthResponse>(json, HealthJson);
        }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException or JsonException or InvalidOperationException or UriFormatException)
        {
            return null;
        }
    }

    private static bool StopRunningInstance(int? ownerPid)
    {
        var currentPid = Environment.ProcessId;
        if (ownerPid is int pid && pid != currentPid)
        {
            return TryStopProcessById(pid);
        }

        int currentSessionId;
        try
        {
            using var self = Process.GetCurrentProcess();
            currentSessionId = self.SessionId;
        }
        catch (InvalidOperationException)
        {
            return false;
        }

        var stoppedAny = false;
        var allExited = true;
        foreach (var process in Process.GetProcesses())
        {
            using (process)
            {
                if (process.Id == currentPid) continue;
                try
                {
                    if (process.SessionId != currentSessionId) continue;
                    if (!process.ProcessName.StartsWith("STLA-TDM", StringComparison.OrdinalIgnoreCase)) continue;
                    stoppedAny = true;
                    if (!process.HasExited)
                    {
                        process.Kill(entireProcessTree: true);
                        if (!process.WaitForExit(15000)) allExited = false;
                    }
                }
                catch (Exception e) when (e is InvalidOperationException or System.ComponentModel.Win32Exception or NotSupportedException)
                {
                    // Ignore processes that already exited or belong to inaccessible system sessions.
                }
            }
        }

        return stoppedAny && allExited;
    }

    private static bool TryStopProcessById(int pid)
    {
        try
        {
            using var process = Process.GetProcessById(pid);
            if (process.HasExited) return true;
            process.Kill(entireProcessTree: true);
            return process.WaitForExit(15000);
        }
        catch (ArgumentException)
        {
            // Already exited.
            return true;
        }
        catch (Exception e) when (e is InvalidOperationException or System.ComponentModel.Win32Exception or NotSupportedException)
        {
            return false;
        }
    }
}
