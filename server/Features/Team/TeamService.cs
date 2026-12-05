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
    public const string Unreachable = "unreachable";
}

public sealed record TeamStatus(
    string State,
    string DeviceId,
    string? MemberId = null,
    string? DisplayName = null,
    string? Role = null,
    bool Offline = false,
    DateTimeOffset? RequestedAt = null)
{
    public bool IsApproved => State == TeamStates.Approved;
    public bool IsAdmin => IsApproved && Role == Roles.Admin && !Offline;
}

public sealed record MemberView(string MemberId, string DisplayName, string Role, bool Enabled, List<DeviceView> Devices);

public sealed record DeviceView(string DeviceId, string LocalAccountId, string DeviceName, string ApprovalState, DateTimeOffset DecidedAt);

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

        var device = current.Devices.FirstOrDefault(d => d.DeviceId == storage.DeviceId && d.LocalAccountId == account.Id);
        var member = device?.MemberId is null ? null : current.Members.FirstOrDefault(m => m.MemberId == device.MemberId);
        if (device is { ApprovalState: DeviceStates.Approved } && member is { Enabled: true })
        {
            return new TeamStatus(TeamStates.Approved, storage.DeviceId, member.MemberId, member.DisplayName, member.Role);
        }

        // A new request after a rejection or revocation puts the device back to waiting.
        var request = roster.ReadRequest(shared, RequestKey(account));
        if (request is not null)
        {
            return new TeamStatus(TeamStates.Pending, storage.DeviceId, RequestedAt: request.RequestedAt);
        }
        return device?.ApprovalState switch
        {
            DeviceStates.Rejected => new TeamStatus(TeamStates.Rejected, storage.DeviceId),
            DeviceStates.Approved or DeviceStates.Revoked => new TeamStatus(TeamStates.Revoked, storage.DeviceId),
            _ => new TeamStatus(TeamStates.Unrequested, storage.DeviceId),
        };
    }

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

    public async Task<TeamStatus> RequestToJoinAsync(Account account)
    {
        var shared = SharedPath();
        var status = await GetStatusAsync(account);
        switch (status.State)
        {
            case TeamStates.NoTeam:
                throw new TeamException(ErrorCodes.TeamNotFound, "There is no team on this shared folder yet.");
            case TeamStates.Approved:
                throw new TeamException(ErrorCodes.AlreadyApproved, "This device is already approved.");
            case TeamStates.Unreachable:
                throw new TeamException(ErrorCodes.SharedDisconnected, "The shared folder cannot be reached.");
        }

        var request = new JoinRequest(
            storage.DeviceId, account.Id, storage.WindowsSid, Environment.UserName, Environment.MachineName,
            account.DisplayName, time.GetUtcNow());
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
                            .Select(d => new DeviceView(d.DeviceId, d.LocalAccountId, d.DeviceName, d.ApprovalState, d.DecidedAt))
                            .ToList()))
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
        return await SharedIo.RunAsync(() => roster.ListRequests(shared));
    }

    public async Task ApproveAsync(string requestKey, string approverMemberId, string? bindToMemberId)
    {
        var shared = SharedPath();
        await SharedIo.RunAsync(() =>
        {
            var request = roster.ReadRequest(shared, requestKey)
                ?? throw new TeamException(ErrorCodes.NotFound, "That request no longer exists.");
            var now = time.GetUtcNow();
            roster.UpdateRoster(shared, current =>
            {
                var members = current.Members.ToList();
                RosterMember member;
                if (bindToMemberId is not null)
                {
                    member = members.FirstOrDefault(m => m.MemberId == bindToMemberId && m.Enabled)
                        ?? throw new TeamException(ErrorCodes.NotFound, "That member does not exist.");
                }
                else
                {
                    member = new RosterMember(Guid.NewGuid().ToString("D"), request.DisplayName, Roles.Member, true);
                    members.Add(member);
                }
                var devices = current.Devices
                    .Where(d => !(d.DeviceId == request.DeviceId && d.LocalAccountId == request.LocalAccountId))
                    .ToList();
                devices.Add(new RosterDevice(
                    request.DeviceId, request.LocalAccountId, member.MemberId, request.WindowsSid, request.DeviceName,
                    DeviceStates.Approved, approverMemberId, now));
                return current with { Members = members, Devices = devices };
            });
            roster.DeleteRequest(shared, requestKey);
        });
    }

    public async Task RejectAsync(string requestKey, string deciderMemberId)
    {
        var shared = SharedPath();
        await SharedIo.RunAsync(() =>
        {
            var request = roster.ReadRequest(shared, requestKey)
                ?? throw new TeamException(ErrorCodes.NotFound, "That request no longer exists.");
            var now = time.GetUtcNow();
            roster.UpdateRoster(shared, current =>
            {
                var devices = current.Devices
                    .Where(d => !(d.DeviceId == request.DeviceId && d.LocalAccountId == request.LocalAccountId))
                    .ToList();
                devices.Add(new RosterDevice(
                    request.DeviceId, request.LocalAccountId, null, request.WindowsSid, request.DeviceName,
                    DeviceStates.Rejected, deciderMemberId, now));
                return current with { Devices = devices };
            });
            roster.DeleteRequest(shared, requestKey);
        });
    }

    public async Task RevokeAsync(string deviceId, string localAccountId, string revokerMemberId)
    {
        var shared = SharedPath();
        await SharedIo.RunAsync(() =>
        {
            var now = time.GetUtcNow();
            roster.UpdateRoster(shared, current =>
            {
                var target = current.Devices.FirstOrDefault(d => d.DeviceId == deviceId && d.LocalAccountId == localAccountId && d.ApprovalState == DeviceStates.Approved)
                    ?? throw new TeamException(ErrorCodes.NotFound, "That device is not approved.");
                var devices = current.Devices.Select(d => d == target ? d with { ApprovalState = DeviceStates.Revoked, DecidedBy = revokerMemberId, DecidedAt = now } : d).ToList();
                var otherAdminRemains = devices.Any(d =>
                    d.ApprovalState == DeviceStates.Approved
                    && current.Members.Any(m => m.MemberId == d.MemberId && m.Role == Roles.Admin && m.Enabled));
                if (!otherAdminRemains)
                {
                    throw new TeamException(ErrorCodes.LastAdmin, "At least one approved administrator device must remain.");
                }
                return current with { Devices = devices };
            });
        });
    }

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
