using StlaTdm.Api.Storage.SharedFolder;

namespace StlaTdm.Api.Features.Sync;

public abstract record PublishOutcome
{
    public sealed record Published(CommitRecord Receipt) : PublishOutcome;

    public sealed record Conflict(string Code) : PublishOutcome;

    // Not published this time; the operation stays queued unchanged.
    public sealed record Retry(string Code, bool LockBusy = false) : PublishOutcome;
}

// Business modules (registrations, uploads, ...) register one handler per action. A handler publishes
// the operation to the shared drive and must be safe to call again with the same operation ID.
public interface IOperationHandler
{
    string Action { get; }

    Task<PublishOutcome> PublishAsync(OutboxOperation operation, string sharedPath, CancellationToken cancellationToken);
}

public static class BusyBackoff
{
    public static readonly TimeSpan Cap = TimeSpan.FromSeconds(120);

    // Repeated lock-busy results back off from 60 s to 120 s, each with +/-20% jitter, never above 120 s.
    public static TimeSpan Next(int consecutiveBusy, double jitter)
    {
        var baseSeconds = consecutiveBusy <= 1 ? 60 : 120;
        var seconds = baseSeconds * (0.8 + 0.4 * Math.Clamp(jitter, 0, 1));
        return TimeSpan.FromSeconds(Math.Min(Cap.TotalSeconds, seconds));
    }

    // Normal polling: every 25 to 35 seconds.
    public static TimeSpan Polling(double jitter) => TimeSpan.FromSeconds(25 + 10 * Math.Clamp(jitter, 0, 1));
}
