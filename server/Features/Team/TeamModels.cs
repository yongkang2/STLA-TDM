namespace StlaTdm.Api.Features.Team;

public static class Roles
{
    public const string Admin = "admin";
    public const string Member = "member";
    public static bool IsValid(string role) => role is Admin or Member;
}

public static class DeviceStates
{
    public const string Approved = "approved";
    public const string Rejected = "rejected";
    public const string Revoked = "revoked";
}

public sealed record RosterMember(string MemberId, string DisplayName, string Role, bool Enabled,
    string? Nickname = null, DateTimeOffset? RemovedAt = null, string? RemovedBy = null, string? RemovalReason = null);

public sealed record RosterDevice(
    string DeviceId,
    string LocalAccountId,
    string? MemberId,
    string WindowsSid,
    string DeviceName,
    string ApprovalState,
    string DecidedBy,
    DateTimeOffset DecidedAt,
    string? WindowsUser = null,
    string? DecidedRequestId = null);

// The team's approval roster, kept on the shared drive and edited only by administrators.
public sealed record Roster(int FormatVersion, int Version, List<RosterMember> Members, List<RosterDevice> Devices)
{
    public const int RecycleFormat = 2;
    public const int CurrentFormat = 3;

    public static Roster Empty() => new(1, 0, [], []);
}

// A device asking to join. The file's presence in team/requests means "pending".
public sealed record JoinRequest(
    string DeviceId,
    string LocalAccountId,
    string WindowsSid,
    string WindowsUser,
    string DeviceName,
    string DisplayName,
    DateTimeOffset RequestedAt,
    string? RequestId = null)
{
    public string Key => $"{DeviceId}_{LocalAccountId}";
}
