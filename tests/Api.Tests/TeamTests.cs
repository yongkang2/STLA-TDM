using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using StlaTdm.Api.Features.Team;
using StlaTdm.Api.Storage;

namespace StlaTdm.Api.Tests;

// One engineer's computer: its own profile (so its own device identity) pointing at the shared folder.
public sealed class Computer : IDisposable
{
    private readonly ApiFactory _factory = new();

    private Computer(string displayName) => DisplayName = displayName;

    public string DisplayName { get; }
    public IServiceProvider Services => _factory.Services;
    public ApiFactory Factory => _factory;
    public TestBrowser Browser { get; private set; } = null!;
    public string DeviceId => _factory.Services.GetRequiredService<StorageContext>().DeviceId;
    public string AccountId { get; private set; } = "";

    public static async Task<Computer> StartAsync(string displayName, string sharedPath)
    {
        var computer = new Computer(displayName);
        computer.Browser = new TestBrowser(computer._factory);
        var username = "u" + Guid.NewGuid().ToString("N")[..10];
        await computer.Browser.RegisterAsync(username, displayName: displayName);
        await computer.Browser.LoginAsync(username);
        computer.AccountId = (await computer.Browser.RefreshSessionAsync()).Account!.Id;
        var connected = await computer.Browser.PutAsync("/api/workspace", new { sharedPath });
        Assert.Equal(HttpStatusCode.OK, connected.StatusCode);
        return computer;
    }

    public async Task<TeamStatusResponse> StatusAsync() =>
        (await (await Browser.GetAsync("/api/team")).Content.ReadFromJsonAsync<TeamStatusResponse>())!;

    public async Task<string> StateAsync() => (await StatusAsync()).State;

    public Task<HttpResponseMessage> CreateTeamAsync() => Browser.PostAsync("/api/team/create");

    public Task<HttpResponseMessage> JoinAsync() => Browser.PostAsync("/api/team/join");

    public async Task<List<JoinRequest>> RequestsAsync() =>
        (await (await Browser.GetAsync("/api/team/requests")).Content.ReadFromJsonAsync<List<JoinRequest>>(new JsonSerializerOptions(JsonSerializerDefaults.Web)))!;

    public Task<HttpResponseMessage> ApproveAsync(JoinRequest request, string? memberId = null) =>
        Browser.PostAsync($"/api/team/requests/{request.Key}/approve", memberId is null ? new { } : new { memberId });

    public Task<HttpResponseMessage> RejectAsync(JoinRequest request) =>
        Browser.PostAsync($"/api/team/requests/{request.Key}/reject");

    public Task<HttpResponseMessage> RevokeAsync(Computer other) =>
        Browser.PostAsync($"/api/team/devices/{other.DeviceId}/{other.AccountId}/revoke");

    public void Dispose() => _factory.Dispose();
}

public class TeamTests : IDisposable
{
    private readonly TempDirectory _share = new();
    private readonly List<Computer> _computers = [];

    private async Task<Computer> NewComputerAsync(string name)
    {
        var computer = await Computer.StartAsync(name, _share.Path);
        _computers.Add(computer);
        return computer;
    }

    private async Task<(Computer Admin, Computer Engineer)> TeamWithPendingEngineerAsync()
    {
        var admin = await NewComputerAsync("Admin Ada");
        await admin.CreateTeamAsync();
        var engineer = await NewComputerAsync("Engineer Eve");
        await engineer.JoinAsync();
        return (admin, engineer);
    }

    private static async Task<string?> CodeAsync(HttpResponseMessage response) =>
        (await response.Content.ReadFromJsonAsync<ApiErrorBody>())?.Code;

    [Fact]
    public async Task Application_names_are_local_to_the_request_and_new_members_can_be_administrators()
    {
        var admin = await NewComputerAsync("Founder");
        (await admin.CreateTeamAsync()).EnsureSuccessStatusCode();
        var peer = await NewComputerAsync("Local Name");
        Assert.Equal("Local Name", (await peer.StatusAsync()).Application!.DisplayName);
        var invalid = await peer.Browser.PostAsync("/api/team/join", new { displayName = " " });
        Assert.Equal(HttpStatusCode.BadRequest, invalid.StatusCode);
        (await peer.Browser.PostAsync("/api/team/join", new { displayName = "  Roster Name  " })).EnsureSuccessStatusCode();
        Assert.Equal("Local Name", (await peer.Browser.RefreshSessionAsync()).Account!.DisplayName);
        var request = Assert.Single(await admin.RequestsAsync());
        Assert.Equal("Roster Name", request.DisplayName);
        (await admin.Browser.PostAsync($"/api/team/requests/{request.Key}/approve", new { role = Roles.Admin })).EnsureSuccessStatusCode();
        var approved = await peer.StatusAsync();
        Assert.Equal(Roles.Admin, approved.Role);
        Assert.Equal("Roster Name", approved.DisplayName);
    }

    [Fact]
    public async Task Member_edits_preserve_identity_and_removal_blocks_all_known_bindings()
    {
        var (admin, engineer) = await TeamWithPendingEngineerAsync();
        (await admin.ApproveAsync(Assert.Single(await admin.RequestsAsync()))).EnsureSuccessStatusCode();
        var id = (await engineer.StatusAsync()).MemberId;
        var second = await NewComputerAsync("Another local name");
        (await second.JoinAsync()).EnsureSuccessStatusCode();
        (await admin.ApproveAsync(Assert.Single(await admin.RequestsAsync()), id)).EnsureSuccessStatusCode();
        Assert.Equal("Engineer Eve", (await second.StatusAsync()).DisplayName);
        var route = $"/api/team/members/{id}";
        object Update(bool enabled, string role = Roles.Member) => new { displayName = "Eve Taylor", nickname = "Evie", role, enabled };
        Assert.Equal(HttpStatusCode.Forbidden, (await engineer.Browser.PostAsync(route, Update(false))).StatusCode);
        (await admin.Browser.PostAsync(route, Update(false))).EnsureSuccessStatusCode();
        foreach (var computer in new[] { engineer, second })
        {
            Assert.Equal(TeamStates.Disabled, await computer.StateAsync());
            Assert.Equal(HttpStatusCode.Forbidden, (await computer.JoinAsync()).StatusCode);
        }
        (await admin.Browser.PostAsync(route, Update(true))).EnsureSuccessStatusCode();
        Assert.Equal(id, (await second.StatusAsync()).MemberId);
        Assert.Equal("Eve Taylor", (await engineer.StatusAsync()).DisplayName);
        var founderId = (await admin.StatusAsync()).MemberId;
        Assert.Equal(ErrorCodes.LastAdmin, await CodeAsync(await admin.Browser.PostAsync($"/api/team/members/{founderId}", Update(true))));
        Assert.Equal(HttpStatusCode.Forbidden, (await admin.Browser.PostAsync($"/api/team/members/{founderId}/remove", new { reason = "Departure", confirmed = true })).StatusCode);
        (await admin.Browser.PostAsync(route + "/remove", new { reason = "Departure", confirmed = true })).EnsureSuccessStatusCode();
        foreach (var computer in new[] { engineer, second })
        {
            Assert.Equal(TeamStates.Removed, await computer.StateAsync());
            Assert.Equal(HttpStatusCode.Forbidden, (await computer.JoinAsync()).StatusCode);
        }
        Assert.Equal(HttpStatusCode.NotFound, (await admin.Browser.PostAsync(route, Update(true))).StatusCode);
        var roster = admin.Services.GetRequiredService<RosterStore>().ReadRoster(_share.Path)!;
        var removed = Assert.Single(roster.Members, member => member.MemberId == id);
        Assert.Equal("Eve Taylor", removed.DisplayName);
        Assert.Equal("Evie", removed.Nickname);
        Assert.Equal("Departure", removed.RemovalReason);
        Assert.Equal(founderId, removed.RemovedBy);
        Assert.Equal(2, roster.Devices.Count(device => device.MemberId == id && device.ApprovalState == DeviceStates.Revoked));
    }

    public void Dispose()
    {
        foreach (var computer in _computers)
        {
            computer.Dispose();
        }
        _share.Dispose();
    }

    [Fact]
    public async Task The_first_person_to_connect_a_new_folder_becomes_its_administrator()
    {
        var first = await NewComputerAsync("Admin Ada");
        Assert.Equal(TeamStates.NoTeam, await first.StateAsync());

        var created = await first.CreateTeamAsync();
        var status = await first.StatusAsync();

        Assert.Equal(HttpStatusCode.OK, created.StatusCode);
        Assert.Equal(TeamStates.Approved, status.State);
        Assert.Equal(Roles.Admin, status.Role);
        Assert.True(File.Exists(Path.Combine(_share.Path, ".stla-tdm", "team", "roster.json")));
    }

    [Fact]
    public async Task A_second_team_cannot_replace_the_first()
    {
        var first = await NewComputerAsync("Admin Ada");
        await first.CreateTeamAsync();
        var second = await NewComputerAsync("Latecomer Lee");

        var again = await second.CreateTeamAsync();

        Assert.Equal(HttpStatusCode.Conflict, again.StatusCode);
        Assert.Equal(ErrorCodes.TeamExists, await CodeAsync(again));
        Assert.Equal(TeamStates.Approved, await first.StateAsync());
    }

    [Fact]
    public async Task Joining_needs_a_team_first()
    {
        var lonely = await NewComputerAsync("Engineer Eve");

        var join = await lonely.JoinAsync();

        Assert.Equal(ErrorCodes.TeamNotFound, await CodeAsync(join));
    }

    [Fact]
    public async Task A_pending_device_cannot_read_team_data_or_act_as_an_administrator()
    {
        var (_, engineer) = await TeamWithPendingEngineerAsync();

        Assert.Equal(TeamStates.Pending, await engineer.StateAsync());
        Assert.Equal(HttpStatusCode.Forbidden, (await engineer.Browser.GetAsync("/api/team/members")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await engineer.Browser.GetAsync("/api/team/requests")).StatusCode);
    }

    [Fact]
    public async Task An_administrator_approves_a_request_and_the_device_gains_access()
    {
        var (admin, engineer) = await TeamWithPendingEngineerAsync();
        var request = Assert.Single(await admin.RequestsAsync());
        Assert.Equal("Engineer Eve", request.DisplayName);

        var approved = await admin.ApproveAsync(request);

        Assert.Equal(HttpStatusCode.NoContent, approved.StatusCode);
        var status = await engineer.StatusAsync();
        Assert.Equal(TeamStates.Approved, status.State);
        Assert.Equal(Roles.Member, status.Role);
        Assert.Equal(HttpStatusCode.OK, (await engineer.Browser.GetAsync("/api/team/members")).StatusCode);
        Assert.Empty(await admin.RequestsAsync());
    }

    [Fact]
    public async Task A_regular_member_cannot_approve_reject_or_revoke()
    {
        var (admin, engineer) = await TeamWithPendingEngineerAsync();
        await admin.ApproveAsync(Assert.Single(await admin.RequestsAsync()));
        var third = await NewComputerAsync("Newcomer Nia");
        await third.JoinAsync();
        var request = Assert.Single(await admin.RequestsAsync());

        var approve = await engineer.ApproveAsync(request);
        var reject = await engineer.RejectAsync(request);
        var revoke = await engineer.RevokeAsync(admin);

        foreach (var response in new[] { approve, reject, revoke })
        {
            Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
            Assert.Equal(ErrorCodes.DeviceNotApproved, await CodeAsync(response));
        }
        Assert.Equal(TeamStates.Pending, await third.StateAsync());
        Assert.Equal(TeamStates.Approved, await admin.StateAsync());
    }

    [Fact]
    public async Task A_rejected_device_is_told_so_and_may_ask_again()
    {
        var (admin, engineer) = await TeamWithPendingEngineerAsync();

        await admin.RejectAsync(Assert.Single(await admin.RequestsAsync()));

        Assert.Equal(TeamStates.Rejected, await engineer.StateAsync());
        await engineer.JoinAsync();
        Assert.Equal(TeamStates.Pending, await engineer.StateAsync());
    }

    [Fact]
    public async Task Approval_can_bind_a_new_device_to_an_existing_member()
    {
        var (admin, engineer) = await TeamWithPendingEngineerAsync();
        await admin.ApproveAsync(Assert.Single(await admin.RequestsAsync()));
        var memberId = (await engineer.StatusAsync()).MemberId;
        var laptop = await NewComputerAsync("Engineer Eve (laptop)");
        await laptop.JoinAsync();

        await admin.ApproveAsync(Assert.Single(await admin.RequestsAsync()), memberId);

        Assert.Equal(memberId, (await laptop.StatusAsync()).MemberId);
        var members = await (await admin.Browser.GetAsync("/api/team/members")).Content.ReadFromJsonAsync<MembersResponse>(new JsonSerializerOptions(JsonSerializerDefaults.Web));
        Assert.Equal(2, members!.Members.Count);
        Assert.Equal(2, members.Members.Single(m => m.MemberId == memberId).Devices.Count);
    }

    [Fact]
    public async Task A_revoked_device_loses_access_and_the_last_administrator_cannot_be_revoked()
    {
        var (admin, engineer) = await TeamWithPendingEngineerAsync();
        await admin.ApproveAsync(Assert.Single(await admin.RequestsAsync()));

        var revoked = await admin.RevokeAsync(engineer);
        var lockout = await admin.RevokeAsync(admin);

        Assert.Equal(HttpStatusCode.NoContent, revoked.StatusCode);
        Assert.Equal(TeamStates.Revoked, await engineer.StateAsync());
        Assert.Equal(HttpStatusCode.Forbidden, (await engineer.Browser.GetAsync("/api/team/members")).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, lockout.StatusCode);
        Assert.Equal(ErrorCodes.LastAdmin, await CodeAsync(lockout));
        Assert.Equal(TeamStates.Approved, await admin.StateAsync());
    }

    [Fact]
    public async Task An_approved_device_keeps_working_offline_and_learns_of_a_revocation_when_it_reconnects()
    {
        var (admin, engineer) = await TeamWithPendingEngineerAsync();
        await admin.ApproveAsync(Assert.Single(await admin.RequestsAsync()));
        Assert.Equal(TeamStates.Approved, await engineer.StateAsync());
        await admin.RevokeAsync(engineer);

        var hidden = _share.Path + "-offline";
        Directory.Move(_share.Path, hidden);
        var offline = await engineer.StatusAsync();
        Directory.Move(hidden, _share.Path);
        var online = await engineer.StatusAsync();

        Assert.Equal(TeamStates.Approved, offline.State);
        Assert.True(offline.Offline);
        Assert.Equal(TeamStates.Revoked, online.State);
    }

    [Fact]
    public async Task A_device_that_was_never_approved_is_unreachable_not_approved_when_offline()
    {
        var (_, engineer) = await TeamWithPendingEngineerAsync();

        var hidden = _share.Path + "-offline";
        Directory.Move(_share.Path, hidden);
        var offline = await engineer.StatusAsync();
        Directory.Move(hidden, _share.Path);

        Assert.Equal(TeamStates.Unreachable, offline.State);
    }

    [Fact]
    public async Task Two_administrators_approving_at_once_lose_nobody()
    {
        var admin = await NewComputerAsync("Admin Ada");
        await admin.CreateTeamAsync();
        var applicants = new List<Computer>();
        for (var i = 0; i < 4; i++)
        {
            var applicant = await NewComputerAsync($"Engineer {i}");
            await applicant.JoinAsync();
            applicants.Add(applicant);
        }

        var requests = await admin.RequestsAsync();
        var results = await Task.WhenAll(requests.Select(r => admin.ApproveAsync(r)));

        Assert.All(results, r => Assert.Equal(HttpStatusCode.NoContent, r.StatusCode));
        foreach (var applicant in applicants)
        {
            Assert.Equal(TeamStates.Approved, await applicant.StateAsync());
        }
    }

    [Fact]
    public async Task A_roster_from_a_newer_version_or_a_damaged_file_is_never_overwritten()
    {
        var admin = await NewComputerAsync("Admin Ada");
        await admin.CreateTeamAsync();
        var rosterPath = Path.Combine(_share.Path, ".stla-tdm", "team", "roster.json");
        var damaged = "{ not json";
        File.WriteAllText(rosterPath, damaged);
        var other = await NewComputerAsync("Other Olga");

        var status = await other.StateAsync();
        var create = await other.CreateTeamAsync();

        Assert.Equal(TeamStates.Unreachable, status);
        Assert.Equal(ErrorCodes.TeamExists, await CodeAsync(create));
        Assert.Equal(damaged, File.ReadAllText(rosterPath));
    }

    [Fact]
    public async Task Request_keys_cannot_escape_the_requests_folder()
    {
        var admin = await NewComputerAsync("Admin Ada");
        await admin.CreateTeamAsync();

        var response = await admin.Browser.PostAsync("/api/team/requests/..%5C..%5Croster/approve", new { });

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }
}
