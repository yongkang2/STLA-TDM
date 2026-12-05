using System.Text.Json;
using StlaTdm.Api.Features.Catalog;
using StlaTdm.Api.Features.Sync;
using StlaTdm.Api.Features.Team;
using StlaTdm.Api.Storage.SharedFolder;

namespace StlaTdm.Api.Features.Uploads;

// Publishes a withdrawal. The permission is checked again here, under the project's log lock and against the
// current roster: only the uploader or an administrator can withdraw.
public sealed class UploadWithdrawHandler(CatalogService catalog, RosterStore rosters) : IOperationHandler
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public string Action => UploadActions.Withdraw;

    public async Task<PublishOutcome> PublishAsync(OutboxOperation operation, string sharedPath, CancellationToken cancellationToken)
    {
        var w = JsonSerializer.Deserialize<WithdrawUpload>(operation.Payload, Json)!;
        await catalog.RequireProjectAsync(sharedPath, operation.Scope);
        var replayer = catalog.Project(sharedPath, operation.Scope);
        await replayer.RefreshAsync();
        var roster = await SharedIo.RunAsync(() => rosters.ReadRoster(sharedPath))
            ?? throw new CommitConflictException(ErrorCodes.TeamNotFound, "There is no team on this shared folder.");
        var memberId = operation.MemberId ?? "";
        var actor = roster.Members.FirstOrDefault(m => m.MemberId == memberId && m.Enabled)
            ?? throw new CommitConflictException(ErrorCodes.DeviceNotApproved, "The member is no longer enabled.");

        var digest = await SharedIo.RunAsync(() => replayer.Changes.Write(operation.OpId, operation.Payload));
        var result = await replayer.AppendAsync(
            operation.OpId, operation.Action, operation.TargetId, digest, memberId,
            receipts =>
            {
                catalog.RequireProjectAsync(sharedPath, operation.Scope).GetAwaiter().GetResult();
                replayer.CatchUp(receipts);
                replayer.Read(s =>
                {
                    var item = s.Uploads.GetValueOrDefault(w.ItemId) ?? throw new CommitConflictException(ErrorCodes.NotFound, "That upload does not exist.");
                    if (!s.HasActiveParent(item)) throw new CommitConflictException(ErrorCodes.NotFound, "That upload does not exist.");
                    if (actor.Role != Roles.Admin && item.UploadedBy != memberId)
                    {
                        throw new CommitConflictException(ErrorCodes.Forbidden, "Only the uploader or an administrator can withdraw this upload.");
                    }
                    if (item.Withdrawn) throw new CommitConflictException(ErrorCodes.Withdrawn, "This upload was already withdrawn.");
                    return true;
                });
            });
        return new PublishOutcome.Published(result.Record);
    }
}
