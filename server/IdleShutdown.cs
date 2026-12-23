using Microsoft.AspNetCore.Http.Features;
using StlaTdm.Api.Features.Sync;
using StlaTdm.Api.Storage.SharedFolder;

namespace StlaTdm.Api;

public enum IdleShutdownPhase
{
    Active,
    IdleCountdown,
    WaitingForWork,
    Stopping,
}

public sealed record IdleShutdownSnapshot(
    IdleShutdownPhase Phase,
    int ActiveClients,
    int ActiveRequests,
    TimeSpan IdleFor,
    TimeSpan GracePeriod);

public sealed record IdleShutdownOptions(
    bool Enabled,
    TimeSpan GracePeriod,
    TimeSpan WorkDrainTimeout,
    TimeSpan CheckInterval)
{
    public static readonly TimeSpan DefaultGracePeriod = TimeSpan.FromMinutes(3);
    public static readonly TimeSpan DefaultWorkDrainTimeout = TimeSpan.FromMinutes(10);
    public static readonly TimeSpan DefaultCheckInterval = TimeSpan.FromSeconds(5);

    public static IdleShutdownOptions From(IConfiguration configuration)
    {
        var checkSeconds = configuration.GetValue<double?>("Launch:IdleCheckIntervalSeconds");
        var checkInterval = checkSeconds is > 0
            ? TimeSpan.FromSeconds(checkSeconds.Value)
            : DefaultCheckInterval;

        var drainSeconds = configuration.GetValue<double?>("Launch:IdleWorkDrainSeconds");
        var workDrainTimeout = drainSeconds is > 0
            ? TimeSpan.FromSeconds(drainSeconds.Value)
            : DefaultWorkDrainTimeout;

        var explicitSeconds = configuration.GetValue<double?>("Launch:IdleShutdownSeconds");
        if (explicitSeconds.HasValue)
        {
            return explicitSeconds.Value > 0
                ? new IdleShutdownOptions(true, TimeSpan.FromSeconds(explicitSeconds.Value), workDrainTimeout, checkInterval)
                : new IdleShutdownOptions(false, TimeSpan.Zero, workDrainTimeout, checkInterval);
        }

        var explicitMinutes = configuration.GetValue<double?>("Launch:IdleShutdownMinutes");
        if (explicitMinutes.HasValue)
        {
            return explicitMinutes.Value > 0
                ? new IdleShutdownOptions(true, TimeSpan.FromMinutes(explicitMinutes.Value), workDrainTimeout, checkInterval)
                : new IdleShutdownOptions(false, TimeSpan.Zero, workDrainTimeout, checkInterval);
        }

        var openBrowser = configuration.GetValue("Launch:OpenBrowser", false);
        return openBrowser
            ? new IdleShutdownOptions(true, DefaultGracePeriod, workDrainTimeout, checkInterval)
            : new IdleShutdownOptions(false, TimeSpan.Zero, workDrainTimeout, checkInterval);
    }
}

// Tracks connected browser tabs and in-flight API work so the desktop service can exit
// gracefully once idle for the configured grace period without interrupting uploads or sync.
public sealed class IdleShutdownMonitor
{
    private readonly object _gate = new();
    private readonly TimeProvider _time;
    private int _activeClients;
    private int _activeRequests;
    private DateTimeOffset? _idleSince;
    private DateTimeOffset? _workDrainSince;
    private IdleShutdownPhase _phase;

    public IdleShutdownMonitor(IdleShutdownOptions options, TimeProvider time)
    {
        Options = options;
        _time = time;
        _idleSince = time.GetUtcNow();
        _phase = options.Enabled ? IdleShutdownPhase.IdleCountdown : IdleShutdownPhase.Active;
    }

    public IdleShutdownOptions Options { get; }

    public IDisposable TrackClient()
    {
        lock (_gate)
        {
            _activeClients++;
            _idleSince = null;
            _workDrainSince = null;
            if (_phase != IdleShutdownPhase.Stopping) _phase = IdleShutdownPhase.Active;
        }
        return new Lease(ReleaseClient);
    }

    public IDisposable TrackRequest()
    {
        lock (_gate)
        {
            _activeRequests++;
            _idleSince = null;
            _workDrainSince = null;
            if (_phase != IdleShutdownPhase.Stopping) _phase = IdleShutdownPhase.Active;
        }
        return new Lease(ReleaseRequest);
    }

    public IdleShutdownSnapshot Snapshot()
    {
        lock (_gate)
        {
            var idleFor = _idleSince is { } since
                ? ClampNonNegative(_time.GetUtcNow() - since)
                : TimeSpan.Zero;
            return new IdleShutdownSnapshot(_phase, _activeClients, _activeRequests, idleFor, Options.GracePeriod);
        }
    }

    public bool Evaluate(bool hasActiveBackgroundWork)
    {
        lock (_gate)
        {
            if (!Options.Enabled)
            {
                _phase = IdleShutdownPhase.Active;
                return false;
            }
            if (_phase == IdleShutdownPhase.Stopping)
            {
                return true;
            }
            if (_activeClients > 0 || _activeRequests > 0)
            {
                _idleSince = null;
                _workDrainSince = null;
                _phase = IdleShutdownPhase.Active;
                return false;
            }

            var now = _time.GetUtcNow();
            _idleSince ??= now;
            if (now - _idleSince.Value < Options.GracePeriod)
            {
                _workDrainSince = null;
                _phase = IdleShutdownPhase.IdleCountdown;
                return false;
            }

            if (hasActiveBackgroundWork)
            {
                _workDrainSince ??= now;
                if (now - _workDrainSince.Value < Options.WorkDrainTimeout)
                {
                    _phase = IdleShutdownPhase.WaitingForWork;
                    return false;
                }
            }

            _phase = IdleShutdownPhase.Stopping;
            return true;
        }
    }

    public string? FormatTrayStatus()
    {
        var snapshot = Snapshot();
        if (!Options.Enabled) return null;
        return snapshot.Phase switch
        {
            IdleShutdownPhase.IdleCountdown when snapshot.ActiveClients == 0 =>
                $"No open pages — auto-exit after {FormatGrace(Options.GracePeriod)} / 无打开页面，空闲 {FormatGraceZh(Options.GracePeriod)} 后自动退出",
            IdleShutdownPhase.WaitingForWork =>
                "Finishing sync before exit… / 正在完成同步，完成后自动退出",
            IdleShutdownPhase.Stopping =>
                "Exiting… / 正在退出…",
            _ => null,
        };
    }

    private void ReleaseClient()
    {
        lock (_gate)
        {
            if (_activeClients > 0) _activeClients--;
            MarkIdleIfQuiet();
        }
    }

    private void ReleaseRequest()
    {
        lock (_gate)
        {
            if (_activeRequests > 0) _activeRequests--;
            MarkIdleIfQuiet();
        }
    }

    private void MarkIdleIfQuiet()
    {
        if (_activeClients == 0 && _activeRequests == 0)
        {
            _idleSince = _time.GetUtcNow();
            _workDrainSince = null;
            if (Options.Enabled && _phase != IdleShutdownPhase.Stopping)
            {
                _phase = IdleShutdownPhase.IdleCountdown;
            }
        }
    }

    private static TimeSpan ClampNonNegative(TimeSpan value) => value < TimeSpan.Zero ? TimeSpan.Zero : value;

    private static string FormatGrace(TimeSpan grace) =>
        grace.TotalMinutes >= 1 && grace.Seconds == 0
            ? $"{(int)grace.TotalMinutes} min"
            : $"{Math.Max(1, (int)Math.Ceiling(grace.TotalSeconds))}s";

    private static string FormatGraceZh(TimeSpan grace) =>
        grace.TotalMinutes >= 1 && grace.Seconds == 0
            ? $"{(int)grace.TotalMinutes} 分钟"
            : $"{Math.Max(1, (int)Math.Ceiling(grace.TotalSeconds))} 秒";

    private sealed class Lease(Action release) : IDisposable
    {
        private Action? _release = release;
        public void Dispose() => Interlocked.Exchange(ref _release, null)?.Invoke();
    }
}

public sealed class IdleShutdownService(
    IdleShutdownMonitor monitor,
    SyncEngine syncEngine,
    OutboxStore outbox,
    SharedFolderMonitor sharedFolder,
    IHostApplicationLifetime lifetime,
    TimeProvider time,
    ILogger<IdleShutdownService> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        if (!monitor.Options.Enabled) return;

        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await Task.Delay(monitor.Options.CheckInterval, time, stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                return;
            }

            if (monitor.Evaluate(HasActiveBackgroundWork()))
            {
                logger.LogInformation(
                    "No active browser pages or pending work for {GracePeriod}; stopping STLA-TDM.",
                    monitor.Options.GracePeriod);
                lifetime.StopApplication();
                return;
            }
        }
    }

    private bool HasActiveBackgroundWork()
    {
        if (syncEngine.IsRunning) return true;
        if (sharedFolder.Current.State == SharedFolderState.Connected)
        {
            try
            {
                if (outbox.List(null, OutboxStatus.Pending).Count > 0) return true;
            }
            catch (Exception e)
            {
                logger.LogWarning(e, "Could not inspect pending outbox items before idle shutdown.");
            }
        }
        return false;
    }
}

public static class IdleShutdownEndpoints
{
    private static readonly TimeSpan StreamHeartbeatInterval = TimeSpan.FromSeconds(30);

    public static void UseIdleShutdownTracking(this WebApplication app)
    {
        app.Use(async (context, next) =>
        {
            var path = context.Request.Path;
            if (!path.StartsWithSegments("/api") ||
                path.Equals("/api/lifecycle/stream", StringComparison.OrdinalIgnoreCase) ||
                path.Equals("/api/health", StringComparison.OrdinalIgnoreCase))
            {
                await next(context);
                return;
            }

            var monitor = context.RequestServices.GetRequiredService<IdleShutdownMonitor>();
            using var _ = monitor.TrackRequest();
            await next(context);
        });
    }

    public static void MapIdleShutdown(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/lifecycle/stream", async (
            HttpContext context,
            IdleShutdownMonitor monitor,
            IHostApplicationLifetime lifetime) =>
        {
            context.Features.Get<IHttpResponseBodyFeature>()?.DisableBuffering();
            context.Response.StatusCode = StatusCodes.Status200OK;
            context.Response.ContentType = "text/event-stream; charset=utf-8";
            context.Response.Headers.CacheControl = "no-cache";
            context.Response.Headers["X-Accel-Buffering"] = "no";

            using var _ = monitor.TrackClient();
            using var linked = CancellationTokenSource.CreateLinkedTokenSource(
                context.RequestAborted,
                lifetime.ApplicationStopping);
            var token = linked.Token;

            try
            {
                await context.Response.WriteAsync(": connected\n\n", token);
                await context.Response.Body.FlushAsync(token);

                while (!token.IsCancellationRequested)
                {
                    await Task.Delay(StreamHeartbeatInterval, token);
                    await context.Response.WriteAsync(": ping\n\n", token);
                    await context.Response.Body.FlushAsync(token);
                }
            }
            catch (OperationCanceledException) when (token.IsCancellationRequested)
            {
            }
        }).AllowAnonymous();
    }
}
