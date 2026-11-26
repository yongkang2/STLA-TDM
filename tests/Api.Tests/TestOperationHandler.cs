using System.Security.Cryptography;
using System.Text;
using StlaTdm.Api.Features.Sync;
using StlaTdm.Api.Storage.SharedFolder;

namespace StlaTdm.Api.Tests;

public sealed class TestOperationHandler : IOperationHandler
{
    public const string TestAction = "test.register";

    private int _calls;

    public string Action => TestAction;

    public List<string> Published { get; } = [];
    public int Calls => _calls;

    // Lets a test change what happens for a given operation (busy, conflict, crash, ...).
    public Func<OutboxOperation, Task<PublishOutcome>?>? Override { get; set; }

    public Func<Task>? BeforePublish { get; set; }

    public async Task<PublishOutcome> PublishAsync(OutboxOperation operation, string sharedPath, CancellationToken cancellationToken)
    {
        Interlocked.Increment(ref _calls);
        if (BeforePublish is not null)
        {
            await BeforePublish();
        }
        if (Override?.Invoke(operation) is { } overridden)
        {
            return await overridden;
        }

        var projectId = operation.Scope;
        var log = new CommitLog(CommitLog.ProjectDirectory(sharedPath, projectId));
        var digest = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(operation.Payload)));
        var result = await log.AppendAsync(operation.OpId, operation.Action, operation.TargetId, digest, operation.MemberId ?? "member", time: TimeProvider.System);
        lock (Published)
        {
            Published.Add(operation.OpId);
        }
        return new PublishOutcome.Published(result.Record);
    }
}
