namespace StlaTdm.Api.Features.Team;

public static class Roles
{
    public const string Admin = "admin";
    public const string Member = "member";
}

public static class DeviceStates
{
    public const string Approved = "approved";
    public const string Rejected = "rejected";
    public const string Revoked = "revoked";
}

public sealed record RosterMember(string MemberId, string DisplayName, string Role, bool Enabled);

public sealed record RosterDevice(
    string DeviceId,
    string LocalAccountId,
    string? MemberId,
    string WindowsSid,
    string DeviceName,
    string ApprovalState,
    string DecidedBy,
    DateTimeOffset DecidedAt);

// The team's approval roster, kept on the shared drive and edited only by administrators.
public sealed record Roster(int FormatVersion, int Version, List<RosterMember> Members, List<RosterDevice> Devices)
{
    public const int CurrentFormat = 1;

    public static Roster Empty() => new(CurrentFormat, 0, [], []);
}

// A device asking to join. The file's presence in team/requests means "pending".
public sealed record JoinRequest(
    string DeviceId,
    string LocalAccountId,
    string WindowsSid,
    string WindowsUser,
    string DeviceName,
    string DisplayName,
    DateTimeOffset RequestedAt)
{
    public string Key => $"{DeviceId}_{LocalAccountId}";
}
