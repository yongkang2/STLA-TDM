using System.Collections.Concurrent;

namespace StlaTdm.Api.Features.Identity;

// Slows password guessing: too many failures lock a username out for a short period.
public sealed class LoginThrottle(TimeProvider time)
{
    public const int MaxFailures = 5;
    public static readonly TimeSpan LockoutDuration = TimeSpan.FromMinutes(5);

    private readonly ConcurrentDictionary<string, (int Failures, DateTimeOffset LockedUntil)> _state = new();

    public bool IsLocked(string username) =>
        _state.TryGetValue(username.ToLowerInvariant(), out var s) && s.LockedUntil > time.GetUtcNow();

    public void RecordFailure(string username)
    {
        var now = time.GetUtcNow();
        _state.AddOrUpdate(
            username.ToLowerInvariant(),
            _ => (1, DateTimeOffset.MinValue),
            (_, s) =>
            {
                var failures = s.LockedUntil != DateTimeOffset.MinValue && s.LockedUntil <= now ? 1 : s.Failures + 1;
                return failures >= MaxFailures ? (0, now + LockoutDuration) : (failures, DateTimeOffset.MinValue);
            });
    }

    public void Reset(string username) => _state.TryRemove(username.ToLowerInvariant(), out _);
}
