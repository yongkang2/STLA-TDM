using System.Net;
using System.Net.Http.Json;
using System.Security.Cryptography;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Data.Sqlite;
using StlaTdm.Api.Storage;
using StlaTdm.Api.Storage.Recovery;
using StlaTdm.Api.Storage.Sqlite;

namespace StlaTdm.Api.Tests;

public class RecoveryTests : IDisposable
{
    private const string Me = "S-1-5-21-1";
    private readonly TempDirectory _temp = new();
    private readonly MutableTimeProvider _time = new();

    private string ProfileDir => Path.Combine(_temp.Path, "profile");

    private StorageOptions Options(string? dataDir = null, string sid = Me) => new(dataDir, ProfileDir, sid);

    public void Dispose() => _temp.Dispose();

    private static string Hash(string path) => Convert.ToHexString(SHA256.HashData(File.ReadAllBytes(path)));

    private static void AddAccount(StorageContext storage, string username)
    {
        using var connection = storage.Database.OpenConnection();
        using var command = connection.CreateCommand();
        command.CommandText = "INSERT INTO local_account (id, username, display_name, password_hash, created_at) VALUES ($id, $user, $user, 'x', '2026-01-01T00:00:00Z')";
        command.Parameters.AddWithValue("$id", Guid.NewGuid().ToString("N"));
        command.Parameters.AddWithValue("$user", username);
        command.ExecuteNonQuery();
    }

    // A data directory of its own identity, created the normal way under a throwaway profile.
    private string MakeData(string name, string sid, params string[] accounts)
    {
        var dataDir = Path.Combine(ProfileDir, name);
        using var storage = StorageContext.Open(new StorageOptions(dataDir, Path.Combine(_temp.Path, "scratch-" + name), sid));
        foreach (var account in accounts) AddAccount(storage, account);
        return dataDir;
    }

    private RecoveryService Service(string code = "data-dir-conflict", StorageOptions? options = null) =>
        new(options ?? Options(), ProfileDir, new StorageStartupException(code, "x"), Migration.LoadEmbedded(), _time);

    [Fact]
    public void Candidate_directories_are_listed_with_their_accounts_and_the_ones_that_cannot_be_used_say_why()
    {
        using (StorageContext.Open(Options())) { }
        var mine = Path.Combine(ProfileDir, "data");
        var other = MakeData("data.restored", Me, "grace");
        var foreign = MakeData("data.someone-else", "S-1-5-21-2", "mallory");
        File.WriteAllText(Path.Combine(ProfileDir, "data.broken.sqlite"), "ignored: not a directory");
        Directory.CreateDirectory(Path.Combine(ProfileDir, "data.empty"));

        var info = Service().Describe();

        Assert.Equal(3, info.Candidates.Count);
        var usable = info.Candidates.Where(c => c.UsableHere).Select(c => c.Path).Order().ToArray();
        Assert.Equal(new[] { mine, other }.Order().ToArray(), usable);
        var stranger = Assert.Single(info.Candidates, c => c.Path == foreign);
        Assert.Equal("other-windows-user", stranger.Problem);
        Assert.Equal(["mallory"], stranger.Accounts);
        Assert.Equal(["grace"], Assert.Single(info.Candidates, c => c.Path == other).Accounts);
        Assert.True(Assert.Single(info.Candidates, c => c.Path == mine).Bound);
    }

    [Fact]
    public void Choosing_another_directory_switches_the_profile_and_leaves_both_databases_untouched()
    {
        using (StorageContext.Open(Options())) { }
        var first = Path.Combine(ProfileDir, "data");
        var other = MakeData("data.restored", Me, "grace");
        var before = (Hash(Path.Combine(first, "state.sqlite")), Hash(Path.Combine(other, "state.sqlite")));
        var service = Service();
        var info = service.Describe();
        var otherProfileId = Assert.Single(info.Candidates, c => c.Path == other).ProfileId;

        var result = service.UseDirectory(other);

        Assert.Equal(other, result.DataDir);
        Assert.Equal(before, (Hash(Path.Combine(first, "state.sqlite")), Hash(Path.Combine(other, "state.sqlite"))));
        Assert.Single(Directory.GetFiles(ProfileDir, "profile.json.*.bak"));
        using var reopened = StorageContext.Open(Options());
        Assert.Equal(other, reopened.Paths.DataDir);
        Assert.Equal(otherProfileId, reopened.ProfileId);
    }

    [Fact]
    public void A_directory_of_another_windows_user_or_without_data_cannot_be_chosen()
    {
        using (StorageContext.Open(Options())) { }
        var foreign = MakeData("data.someone-else", "S-1-5-21-2", "mallory");
        var service = Service();

        var other = Assert.Throws<RecoveryException>(() => service.UseDirectory(foreign));
        var nothing = Assert.Throws<RecoveryException>(() => service.UseDirectory(Path.Combine(_temp.Path, "empty")));

        Assert.Equal("other-windows-user", other.Code);
        Assert.Equal("candidate-missing", nothing.Code);
        Assert.Equal(Path.Combine(ProfileDir, "data"), ProfileStore.Read(Path.Combine(ProfileDir, "profile.json"))!.DataDir);
    }

    [Fact]
    public void The_copy_taken_before_an_upgrade_is_put_back_and_the_damaged_database_is_kept_beside_it()
    {
        string dataDir;
        string profileId;
        using (var storage = StorageContext.Open(Options()))
        {
            AddAccount(storage, "ada");
            dataDir = storage.Paths.DataDir;
            profileId = storage.ProfileId;
            using var connection = storage.Database.OpenConnection();
            using var destination = new SqliteConnection(new SqliteConnectionStringBuilder { DataSource = Path.Combine(storage.Paths.Backups, Migrator.BackupFileName), Pooling = false }.ToString());
            destination.Open();
            connection.BackupDatabase(destination);
        }
        File.WriteAllText(Path.Combine(dataDir, "state.sqlite"), "damaged by an upgrade that stopped halfway");
        var error = Assert.Throws<StorageStartupException>(() => StorageContext.Open(Options()));
        var service = Service(error.Code);

        var info = service.Describe();
        var backup = Assert.Single(info.Backups);
        var result = service.RestoreBackup();

        Assert.Equal("database-unreadable", error.Code);
        Assert.True(backup.Valid);
        Assert.Contains("state.failed-", result.Message);
        Assert.Equal("damaged by an upgrade that stopped halfway", File.ReadAllText(Assert.Single(Directory.GetFiles(dataDir, "state.failed-*.sqlite"))));
        using var reopened = StorageContext.Open(Options());
        Assert.Equal(profileId, reopened.ProfileId);
        Assert.Equal(["ada"], service.FindCandidates().Single().Accounts);
    }

    [Fact]
    public void A_backup_that_fails_its_check_is_not_used()
    {
        string dataDir;
        using (var storage = StorageContext.Open(Options())) dataDir = storage.Paths.DataDir;
        var backup = Path.Combine(dataDir, "backups", Migrator.BackupFileName);
        File.WriteAllText(backup, "not a database either");
        var before = Hash(Path.Combine(dataDir, "state.sqlite"));

        var error = Assert.Throws<RecoveryException>(() => Service().RestoreBackup());

        Assert.Equal("backup-invalid", error.Code);
        Assert.Equal(before, Hash(Path.Combine(dataDir, "state.sqlite")));
        Assert.Empty(Directory.GetFiles(dataDir, "state.failed-*"));
    }

    [Fact]
    public void Starting_over_only_sets_the_old_profile_and_data_aside_and_the_next_start_is_a_new_device()
    {
        string oldId;
        string oldHash;
        using (var storage = StorageContext.Open(Options()))
        {
            AddAccount(storage, "ada");
            oldId = storage.ProfileId;
        }
        oldHash = Hash(Path.Combine(ProfileDir, "data", "state.sqlite"));

        Service().StartNew();

        Assert.False(File.Exists(Path.Combine(ProfileDir, "profile.json")));
        Assert.Single(Directory.GetFiles(ProfileDir, "profile.json.*.bak"));
        var kept = Assert.Single(Directory.GetDirectories(ProfileDir, "data.*.old"));
        Assert.Equal(oldHash, Hash(Path.Combine(kept, "state.sqlite")));
        using var fresh = StorageContext.Open(Options());
        Assert.NotEqual(oldId, fresh.ProfileId);
        Assert.Equal(Path.Combine(ProfileDir, "data"), fresh.Paths.DataDir);
    }

    [Fact]
    public void Migrating_copies_the_state_and_keys_checks_the_copy_and_only_then_switches_the_profile()
    {
        string source;
        string profileId;
        using (var storage = StorageContext.Open(Options()))
        {
            AddAccount(storage, "ada");
            source = storage.Paths.DataDir;
            profileId = storage.ProfileId;
        }
        File.WriteAllText(Path.Combine(source, "keys", "key-1.xml"), "<key/>");
        var target = Path.Combine(_temp.Path, "moved");

        var result = Service().MigrateCopy(target);

        Assert.Equal(target, result.DataDir);
        Assert.True(File.Exists(Path.Combine(target, "migration.manifest.json")));
        Assert.Equal("<key/>", File.ReadAllText(Path.Combine(target, "keys", "key-1.xml")));
        Assert.True(File.Exists(Path.Combine(source, "state.sqlite")));
        using var reopened = StorageContext.Open(Options());
        Assert.Equal(target, reopened.Paths.DataDir);
        Assert.Equal(profileId, reopened.ProfileId);
    }

    [Fact]
    public void Migrating_into_a_directory_that_is_not_empty_or_into_itself_changes_nothing()
    {
        string source;
        using (var storage = StorageContext.Open(Options())) source = storage.Paths.DataDir;
        var busy = Path.Combine(_temp.Path, "busy");
        Directory.CreateDirectory(busy);
        File.WriteAllText(Path.Combine(busy, "other.txt"), "someone else's file");
        var service = Service();

        var notEmpty = Assert.Throws<RecoveryException>(() => service.MigrateCopy(busy));
        var same = Assert.Throws<RecoveryException>(() => service.MigrateCopy(source));

        Assert.Equal("target-not-empty", notEmpty.Code);
        Assert.Equal("same-directory", same.Code);
        Assert.Equal("other.txt", Path.GetFileName(Assert.Single(Directory.GetFiles(busy))));
        Assert.Equal(source, ProfileStore.Read(Path.Combine(ProfileDir, "profile.json"))!.DataDir);
    }

    [Fact]
    public async Task The_recovery_page_reports_the_problem_lists_the_choices_and_accepts_steps_only_from_its_own_origin()
    {
        using (StorageContext.Open(Options())) { }
        // The recovery page reads the Windows user from the system, so the data it should accept belongs to the real current user.
        var other = MakeData("data.restored", StorageContext.CurrentWindowsSid(), "grace");
        var builder = WebApplication.CreateBuilder();
        builder.WebHost.UseTestServer();
        builder.Configuration["Storage:ProfileDir"] = ProfileDir;
        builder.Configuration["Storage:DataDir"] = null;
        var app = RecoveryHost.Build(builder, new StorageStartupException("data-dir-missing", "The bound data directory is gone."), stopAfterAction: false);
        await app.StartAsync();
        try
        {
            var client = app.GetTestClient();

            var health = await client.GetFromJsonAsync<RecoveryHealth>("/api/health", new System.Text.Json.JsonSerializerOptions(System.Text.Json.JsonSerializerDefaults.Web));
            var info = await client.GetFromJsonAsync<RecoveryInfo>("/api/recovery", new System.Text.Json.JsonSerializerOptions(System.Text.Json.JsonSerializerDefaults.Web));
            var noOrigin = await client.PostAsJsonAsync("/api/recovery/use-directory", new { path = other });
            var request = new HttpRequestMessage(HttpMethod.Post, "/api/recovery/use-directory") { Content = JsonContent.Create(new { path = other }) };
            request.Headers.Add("Origin", "http://localhost");
            var accepted = await client.SendAsync(request);
            var elsewhere = await client.GetAsync("/api/projects");

            Assert.Equal("data-dir-missing", health!.Recovery.Code);
            Assert.Contains(info!.Candidates, c => c.Path == other && c.UsableHere);
            Assert.Equal(HttpStatusCode.Forbidden, noOrigin.StatusCode);
            Assert.Equal(HttpStatusCode.OK, accepted.StatusCode);
            Assert.Equal(HttpStatusCode.ServiceUnavailable, elsewhere.StatusCode);
            Assert.Equal(other, ProfileStore.Read(Path.Combine(ProfileDir, "profile.json"))!.DataDir);
        }
        finally
        {
            await app.StopAsync();
        }
    }
}
