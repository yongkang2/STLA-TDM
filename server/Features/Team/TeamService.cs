using StlaTdm.Api.Features.Identity;
using StlaTdm.Api.Features.Workspace;
using StlaTdm.Api.Storage;
using StlaTdm.Api.Storage.SharedFolder;
using StlaTdm.Api.Storage.Sqlite;

namespace StlaTdm.Api.Features.Team;

public static class TeamStates
{
    public const string NoWorkspace = "noWorkspace";
    public const string NoTeam = "noTeam";
    public const string Unrequested = "unrequested";
    public const string Pending = "pending";
    public const string Approved = "approved";
    public const string Rejected = "rejected";
    public const string Revoked = "revoked";
    public const string Disabled = "disabled";
    public const string Removed = "removed";
    public const string Unreachable = "unreachable";
}

public sealed record TeamStatus(
    string State,
    string DeviceId,
    string? MemberId = null,
    string? DisplayName = null,
    string? Role = null,
    bool Offline = false,
    DateTimeOffset? RequestedAt = null,
    JoinDetails? Application = null)
{
    public bool IsApproved => State == TeamStates.Approved;
    public bool IsAdmin => IsApproved && Role == Roles.Admin && !Offline;
}

public sealed record JoinDetails(string DisplayName, string DeviceName, string WindowsUser);

public sealed record MemberView(string MemberId, string DisplayName, string Role, bool Enabled, List<DeviceView> Devices,
    string? Nickname = null, bool Removed = false);

public sealed record DeviceView(string DeviceId, string LocalAccountId, string DeviceName, string ApprovalState,
    DateTimeOffset DecidedAt, string? WindowsUser = null);

public sealed record MembersResponse(int Version, List<MemberView> Members);

public sealed class TeamException(string code, string message) : Exception(message)
{
    public string Code { get; } = code;
}

public sealed class TeamService(
    WorkspaceStore workspace, RosterStore roster, StorageContext storage, StateDatabase database, TimeProvider time)
{
    private string SharedPath() =>
        workspace.Get()?.SharedPath ?? throw new TeamException(ErrorCodes.SharedDisconnected, "No shared folder is configured.");

    public async Task<TeamStatus> GetStatusAsync(Account account)
    {
        if (workspace.Get() is not { } config)
        {
            return new TeamStatus(TeamStates.NoWorkspace, storage.DeviceId);
        }

        try
        {
            var status = await SharedIo.RunAsync(() => Resolve(config.SharedPath, account));
            SaveCache(account.Id, status);
            return status;
        }
        catch (SharedFolderException e) when (e.Code != ErrorCodes.UnsupportedFormat)
        {
            // Offline: an approved device keeps working from its last verified approval until it can re-check.
            if (LoadCache(account.Id) is { State: TeamStates.Approved } cached)
            {
                return cached with { Offline = true };
            }
            return new TeamStatus(TeamStates.Unreachable, storage.DeviceId);
        }
    }

    private TeamStatus Resolve(string shared, Account account)
    {
        var current = roster.ReadRoster(shared);
        if (current is null)
        {
            return new TeamStatus(TeamStates.NoTeam, storage.DeviceId);
        }

        var device = FindDevice(current, storage.DeviceId, account.Id);
        var member = FindMember(current, device);
        if (member is { RemovedAt: not null }) return new TeamStatus(TeamStates.Removed, storage.DeviceId);
        if (member is { Enabled: false }) return new TeamStatus(TeamStates.Disabled, storage.DeviceId);
        if (device is { ApprovalState: DeviceStates.Approved } && member is { Enabled: true })
        {
            return new TeamStatus(TeamStates.Approved, storage.DeviceId, member.MemberId, member.DisplayName, member.Role);
        }

        // A new request after a rejection or revocation puts the device back to waiting.
        var request = roster.ReadRequest(shared, RequestKey(account));
        if (request is not null && IsPending(request, device))
        {
            return new TeamStatus(TeamStates.Pending, storage.DeviceId, RequestedAt: request.RequestedAt);
        }
        var state = device?.ApprovalState switch
        {
            DeviceStates.Rejected => TeamStates.Rejected,
            DeviceStates.Approved or DeviceStates.Revoked => TeamStates.Revoked,
            _ => TeamStates.Unrequested,
        };
        return new TeamStatus(state, storage.DeviceId,
            Application: new JoinDetails(account.DisplayName, Environment.MachineName, Environment.UserName));
    }

    private static RosterDevice? FindDevice(Roster current, string deviceId, string accountId) =>
        current.Devices.FirstOrDefault(d => d.DeviceId == deviceId && d.LocalAccountId == accountId);

    private static RosterMember? FindMember(Roster current, RosterDevice? device) =>
        device?.MemberId is null ? null : current.Members.FirstOrDefault(m => m.MemberId == device.MemberId);

    private static bool IsPending(JoinRequest request, RosterDevice? device) =>
        device is null || (device.ApprovalState != DeviceStates.Approved
            && (request.RequestId is null || request.RequestId != device.DecidedRequestId));

    private string RequestKey(Account account) => $"{storage.DeviceId}_{account.Id}";

    // The first person to connect a new shared folder becomes its administrator; only one can win.
    public async Task<TeamStatus> CreateTeamAsync(Account account)
    {
        var shared = SharedPath();
        var now = time.GetUtcNow();
        var memberId = Guid.NewGuid().ToString("D");
        var created = Roster.Empty() with
        {
            Version = 1,
            Members = [new RosterMember(memberId, account.DisplayName, Roles.Admin, true)],
            Devices =
            [
                new RosterDevice(storage.DeviceId, account.Id, memberId, storage.WindowsSid, Environment.MachineName,
                    DeviceStates.Approved, memberId, now),
            ],
        };
        if (!await SharedIo.RunAsync(() => roster.TryCreateRoster(shared, created)))
        {
            throw new TeamException(ErrorCodes.TeamExists, "This shared folder already has a team.");
        }
        return await GetStatusAsync(account);
    }

    public async Task<TeamStatus> RequestToJoinAsync(Account account, string? displayName = null)
    {
        var shared = SharedPath();
        var status = await GetStatusAsync(account);
        switch (status.State)
        {
            case TeamStates.Pending:
                return status;
            case TeamStates.Disabled or TeamStates.Removed:
                throw new TeamException(ErrorCodes.DeviceNotApproved, "This team membership does not allow applications.");
            case TeamStates.NoTeam:
                throw new TeamException(ErrorCodes.TeamNotFound, "There is no team on this shared folder yet.");
            case TeamStates.Approved:
                throw new TeamException(ErrorCodes.AlreadyApproved, "This device is already approved.");
            case TeamStates.Unreachable:
                throw new TeamException(ErrorCodes.SharedDisconnected, "The shared folder cannot be reached.");
        }

        var name = ValidateDisplayName(displayName ?? account.DisplayName);
        var request = new JoinRequest(
            storage.DeviceId, account.Id, storage.WindowsSid, Environment.UserName, Environment.MachineName,
            name, time.GetUtcNow(), Guid.NewGuid().ToString("N"));
        await SharedIo.RunAsync(() => roster.WriteRequest(shared, request));
        return await GetStatusAsync(account);
    }

    public async Task<MembersResponse> ListMembersAsync()
    {
        try
        {
            var shared = SharedPath();
            var current = await SharedIo.RunAsync(() => roster.ReadRoster(shared))
                ?? throw new TeamException(ErrorCodes.TeamNotFound, "There is no team on this shared folder.");
            var response = new MembersResponse(
                current.Version,
                current.Members
                    .Select(m => new MemberView(
                        m.MemberId, m.DisplayName, m.Role, m.Enabled,
                        current.Devices.Where(d => d.MemberId == m.MemberId)
                            .Select(d => new DeviceView(d.DeviceId, d.LocalAccountId, d.DeviceName, d.ApprovalState, d.DecidedAt, d.WindowsUser))
                            .ToList(), m.Nickname, m.RemovedAt is not null))
                    .ToList());
            SaveMembersCache(response);
            return response;
        }
        catch (SharedFolderException) when (LoadMembersCache() is { } cached)
        {
            return cached;
        }
    }

    private const string MembersCacheKey = "members_cache";

    private void SaveMembersCache(MembersResponse members)
    {
        using var connection = database.OpenConnection();
        using var command = connection.CreateCommand();
        command.CommandText = "INSERT INTO meta (key, value) VALUES ($key, $value) ON CONFLICT(key) DO UPDATE SET value = excluded.value";
        command.Parameters.AddWithValue("$key", MembersCacheKey);
        command.Parameters.AddWithValue("$value", System.Text.Json.JsonSerializer.Serialize(members));
        command.ExecuteNonQuery();
    }

    private MembersResponse? LoadMembersCache()
    {
        using var connection = database.OpenConnection();
        using var command = connection.CreateCommand();
        command.CommandText = "SELECT value FROM meta WHERE key = $key";
        command.Parameters.AddWithValue("$key", MembersCacheKey);
        return command.ExecuteScalar() is string json ? System.Text.Json.JsonSerializer.Deserialize<MembersResponse>(json) : null;
    }

    public async Task<List<JoinRequest>> ListRequestsAsync()
    {
        var shared = SharedPath();
        return await SharedIo.RunAsync(() =>
        {
            var current = roster.ReadRoster(shared) ?? throw new TeamException(ErrorCodes.TeamNotFound, "There is no team on this shared folder.");
            return roster.ListRequests(shared).Where(request => CanDecide(current, request)).ToList();
        });
    }

    private static bool CanDecide(Roster current, JoinRequest request)
    {
        var device = FindDevice(current, request.DeviceId, request.LocalAccountId);
        return IsPending(request, device) && FindMember(current, device) is not { Enabled: false };
    }

    public Task ApproveAsync(string requestKey, Account actor, string? bindToMemberId, string? role, string? requestId) =>
        DecideAsync(requestKey, actor, approved: true, bindToMemberId, role, requestId);

    public Task RejectAsync(string requestKey, Account actor, string? requestId) =>
        DecideAsync(requestKey, actor, approved: false, null, null, requestId);

    private async Task DecideAsync(string requestKey, Account actor, bool approved, string? bindToMemberId, string? role, string? requestId)
    {
        var shared = SharedPath();
        await SharedIo.RunAsync(() =>
        {
            roster.UpdateRoster(shared, current =>
            {
                var administrator = RequireAdmin(current, actor);
                var request = roster.ReadRequest(shared, requestKey);
                if (request is null || (requestId is not null && request.RequestId != requestId) || !CanDecide(current, request))
                    throw new TeamException(ErrorCodes.NotFound, "That request is no longer pending.");
                var prior = FindDevice(current, request.DeviceId, request.LocalAccountId);
                var memberId = prior?.MemberId;
                var members = current.Members.ToList();
                if (approved)
                {
                    if (bindToMemberId is not null)
                    {
                        var target = members.FirstOrDefault(m => m.MemberId == bindToMemberId && m.Enabled && m.RemovedAt is null)
                            ?? throw new TeamException(ErrorCodes.NotFound, "That member is unavailable.");
                        memberId = target.MemberId;
                    }
                    else
                    {
                        memberId = Guid.NewGuid().ToString("D");
                        members.Add(new RosterMember(memberId, ValidateDisplayName(request.DisplayName), ValidateRole(role ?? Roles.Member), true));
                    }
                }
                var devices = current.Devices.Where(d => d != prior).ToList();
                devices.Add(new RosterDevice(
                    request.DeviceId, request.LocalAccountId, memberId, request.WindowsSid, request.DeviceName,
                    approved ? DeviceStates.Approved : DeviceStates.Rejected, administrator, time.GetUtcNow(), request.WindowsUser, request.RequestId));
                return current with { Members = members, Devices = devices };
            }, () => roster.DeleteRequest(shared, requestKey));
        });
    }

    public async Task RevokeAsync(string deviceId, string localAccountId, Account actor)
    {
        var shared = SharedPath();
        await SharedIo.RunAsync(() =>
        {
            var now = time.GetUtcNow();
            roster.UpdateRoster(shared, current =>
            {
                var revokerMemberId = RequireAdmin(current, actor);
                var target = current.Devices.FirstOrDefault(d => d.DeviceId == deviceId && d.LocalAccountId == localAccountId && d.ApprovalState == DeviceStates.Approved)
                    ?? throw new TeamException(ErrorCodes.NotFound, "That device is not approved.");
                var devices = current.Devices.Select(d => d == target ? d with { ApprovalState = DeviceStates.Revoked, DecidedBy = revokerMemberId, DecidedAt = now } : d).ToList();
                return KeepAdministrator(current with { Devices = devices });
            });
        });
    }

    public Task UpdateMemberAsync(string memberId, Account actor, string displayName, string? nickname, string role, bool enabled) =>
        ChangeMemberAsync(memberId, actor, (current, member, _) =>
        {
            var name = ValidateDisplayName(displayName);
            nickname = nickname?.Trim();
            if (nickname?.Length > 64) throw new TeamException(ErrorCodes.FieldInvalid, "The nickname must be at most 64 characters.");
            var updated = member with { DisplayName = name, Nickname = nickname, Role = ValidateRole(role), Enabled = enabled };
            return KeepAdministrator(current with { Members = current.Members.Select(m => m == member ? updated : m).ToList() });
        });

    public Task RemoveMemberAsync(string memberId, Account actor, string reason) =>
        ChangeMemberAsync(memberId, actor, (current, member, administrator) =>
        {
            if (member.Role == Roles.Admin) throw new TeamException(ErrorCodes.Forbidden, "An administrator must be made a regular member first.");
            reason = reason.Trim();
            if (reason.Length is < 1 or > 500) throw new TeamException(ErrorCodes.FieldInvalid, "A removal reason of 1 to 500 characters is required.");
            var now = time.GetUtcNow();
            var removed = member with { Enabled = false, RemovedAt = now, RemovedBy = administrator, RemovalReason = reason };
            return current with
            {
                Members = current.Members.Select(m => m == member ? removed : m).ToList(),
                Devices = current.Devices.Select(d => d.MemberId == memberId
                    ? d with { ApprovalState = DeviceStates.Revoked, DecidedBy = administrator, DecidedAt = now } : d).ToList(),
            };
        });

    private async Task ChangeMemberAsync(string memberId, Account actor, Func<Roster, RosterMember, string, Roster> change)
    {
        var shared = SharedPath();
        await SharedIo.RunAsync(() => roster.UpdateRoster(shared, current =>
        {
            var administrator = RequireAdmin(current, actor);
            var member = current.Members.FirstOrDefault(m => m.MemberId == memberId && m.RemovedAt is null)
                ?? throw new TeamException(ErrorCodes.NotFound, "That member is unavailable.");
            return change(current, member, administrator) with { FormatVersion = Roster.CurrentFormat };
        }));
    }

    private string RequireAdmin(Roster current, Account actor)
    {
        var binding = FindDevice(current, storage.DeviceId, actor.Id);
        if (binding?.ApprovalState == DeviceStates.Approved && FindMember(current, binding) is { Enabled: true, Role: Roles.Admin } administrator)
            return administrator.MemberId;
        throw new TeamException(ErrorCodes.DeviceNotApproved, "Administrator access is required.");
    }

    private static Roster KeepAdministrator(Roster current)
    {
        if (!current.Devices.Any(d => d.ApprovalState == DeviceStates.Approved && FindMember(current, d) is { Enabled: true, Role: Roles.Admin }))
            throw new TeamException(ErrorCodes.LastAdmin, "At least one approved administrator device must remain.");
        return current;
    }

    private static string ValidateDisplayName(string displayName)
    {
        var name = displayName.Trim();
        return name.Length is >= 1 and <= 64 ? name
            : throw new TeamException(ErrorCodes.DisplayNameInvalid, "The display name must be 1 to 64 characters.");
    }

    private static string ValidateRole(string role) => Roles.IsValid(role) ? role
        : throw new TeamException(ErrorCodes.FieldInvalid, "The role is invalid.");

    private void SaveCache(string accountId, TeamStatus status)
    {
        using var connection = database.OpenConnection();
        using var command = connection.CreateCommand();
        command.CommandText = """
            INSERT INTO team_cache (account_id, state, role, member_id, display_name, verified_at)
            VALUES ($id, $state, $role, $member, $name, $at)
            ON CONFLICT(account_id) DO UPDATE SET state = excluded.state, role = excluded.role,
                member_id = excluded.member_id, display_name = excluded.display_name, verified_at = excluded.verified_at
            """;
        command.Parameters.AddWithValue("$id", accountId);
        command.Parameters.AddWithValue("$state", status.State);
        command.Parameters.AddWithValue("$role", (object?)status.Role ?? DBNull.Value);
        command.Parameters.AddWithValue("$member", (object?)status.MemberId ?? DBNull.Value);
        command.Parameters.AddWithValue("$name", (object?)status.DisplayName ?? DBNull.Value);
        command.Parameters.AddWithValue("$at", time.GetUtcNow().ToString("O"));
        command.ExecuteNonQuery();
    }

    private TeamStatus? LoadCache(string accountId)
    {
        using var connection = database.OpenConnection();
        using var command = connection.CreateCommand();
        command.CommandText = "SELECT state, role, member_id, display_name FROM team_cache WHERE account_id = $id";
        command.Parameters.AddWithValue("$id", accountId);
        using var reader = command.ExecuteReader();
        return reader.Read()
            ? new TeamStatus(
                reader.GetString(0), storage.DeviceId,
                reader.IsDBNull(2) ? null : reader.GetString(2),
                reader.IsDBNull(3) ? null : reader.GetString(3),
                reader.IsDBNull(1) ? null : reader.GetString(1))
            : null;
    }
}
