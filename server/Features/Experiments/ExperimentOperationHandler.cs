using System.Text.Json;
using StlaTdm.Api.Features.Catalog;
using StlaTdm.Api.Features.Sync;
using StlaTdm.Api.Features.Team;
using StlaTdm.Api.Storage.SharedFolder;

namespace StlaTdm.Api.Features.Experiments;

// Publishes saved registrations and edits. Permissions are checked again here, under the project's log
// lock and against the current roster, so queued offline work gets the same rules as live work.
public sealed class ExperimentOperationHandler(string action, CatalogService catalog, RosterStore rosters) : IOperationHandler
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public string Action => action;

    public async Task<PublishOutcome> PublishAsync(OutboxOperation operation, string sharedPath, CancellationToken cancellationToken)
    {
        await catalog.RequireOpenProjectAsync(sharedPath, operation.Scope);
        var replayer = catalog.Project(sharedPath, operation.Scope);
        await replayer.RefreshAsync();
        var roster = await SharedIo.RunAsync(() => rosters.ReadRoster(sharedPath))
            ?? throw new CommitConflictException(ErrorCodes.TeamNotFound, "There is no team on this shared folder.");
        var memberId = operation.MemberId ?? "";

        var digest = await SharedIo.RunAsync(() => replayer.Changes.Write(operation.OpId, operation.Payload));
        var result = await replayer.AppendAsync(
            operation.OpId, operation.Action, operation.TargetId, digest, memberId,
            receipts =>
            {
                replayer.CatchUp(receipts);
                replayer.Read(state =>
                {
                    Validate(operation, state, roster, memberId);
                    return true;
                });
            });
        return new PublishOutcome.Published(result.Record);
    }

    private static void Validate(OutboxOperation operation, ProjectScopeState state, Roster roster, string memberId)
    {
        RosterMember? Member(string id) => roster.Members.FirstOrDefault(m => m.MemberId == id && m.Enabled);
        var actor = Member(memberId) ?? throw new CommitConflictException(ErrorCodes.DeviceNotApproved, "The member is no longer enabled.");
        var admin = actor.Role == Roles.Admin;

        switch (operation.Action)
        {
            case ExperimentActions.Create:
            {
                using var payload = JsonDocument.Parse(operation.Payload);
                var c = payload.RootElement.Deserialize<CreateExperiment>(Json)!;
                if (c.RegisteredBy != memberId) throw new CommitConflictException(ErrorCodes.Forbidden, "A registration can only be submitted by the member it names.");
                if (c.CategoryId.Length > 0)
                {
                    // Drafts created before named tests were introduced have no testId property at all.
                    state.RequireOpenCategory(c.CategoryId, requireLeaf: payload.RootElement.TryGetProperty("testId", out _));
                    if (c.TestId is { } testId &&
                        (TestDefinition.For(c.CategoryId, c.Fields.Name).Id != testId || state.FindTest(testId) is null))
                        throw new CommitConflictException(ErrorCodes.NotFound, "The test does not exist in this category.");
                }
                if (c.Fields.ExecutorId.Length > 0 && Member(c.Fields.ExecutorId) is null) throw new CommitConflictException(ErrorCodes.NotFound, "The executing engineer is not an active member.");
                if (state.Experiments.ContainsKey(c.Id)) throw new CommitConflictException(ErrorCodes.NameConflict, "That registration already exists.");
                break;
            }
            case ExperimentActions.Update:
            {
                var u = JsonSerializer.Deserialize<UpdateExperiment>(operation.Payload, Json)!;
                var e = state.Experiments.GetValueOrDefault(u.Id) ?? throw new CommitConflictException(ErrorCodes.NotFound, "The test does not exist.");
                if (!admin && memberId != e.RegisteredBy && memberId != e.ExecutorId)
                {
                    throw new CommitConflictException(ErrorCodes.Forbidden, "Only the registrant, the executing engineer, or an administrator can edit this test.");
                }
                if (e.Version != u.BaseVersion) throw new CommitConflictException(ErrorCodes.VersionConflict, "The test was changed by someone else.");
                if (e.TestId is not null && u.Fields.Name != e.Name)
                    throw new CommitConflictException(ErrorCodes.FieldInvalid, "A record stays in its original test.");
                if (u.Fields.ExecutorId.Length > 0 && Member(u.Fields.ExecutorId) is null) throw new CommitConflictException(ErrorCodes.NotFound, "The executing engineer is not an active member.");
                break;
            }
            case ExperimentActions.Validity:
            {
                var v = JsonSerializer.Deserialize<SetValidity>(operation.Payload, Json)!;
                var e = state.Experiments.GetValueOrDefault(v.Id) ?? throw new CommitConflictException(ErrorCodes.NotFound, "The test does not exist.");
                if (!admin && memberId != e.ExecutorId)
                {
                    throw new CommitConflictException(ErrorCodes.Forbidden, "Only the executing engineer or an administrator can judge validity.");
                }
                break;
            }
        }
    }
}
