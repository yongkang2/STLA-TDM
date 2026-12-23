using Microsoft.Data.Sqlite;
using StlaTdm.Api.Storage;
using StlaTdm.Api.Storage.Sqlite;

namespace StlaTdm.Api.Tests;

public class StorageContextTests : IDisposable
{
    private readonly TempDirectory _temp = new();

    private StorageOptions Options(string? dataDir = null, string? sid = null) =>
        new(dataDir, Path.Combine(_temp.Path, "profile"), sid);

    public void Dispose() => _temp.Dispose();

    [Fact]
    public void First_open_creates_data_layout_and_profile()
    {
        using var storage = StorageContext.Open(Options());

        Assert.True(File.Exists(storage.Paths.StateDatabase));
        Assert.True(File.Exists(storage.Paths.ProfileFile));
        foreach (var directory in new[] { storage.Paths.Keys, storage.Paths.Cache, storage.Paths.Backups, storage.Paths.Logs })
        {
            Assert.True(Directory.Exists(directory));
        }
        Assert.Equal("STLA-TDM", storage.Database.GetMeta("product"));
        Assert.Equal(storage.ProfileId, storage.Database.GetMeta("profile_id"));
    }

    [Fact]
    public void Second_instance_is_refused_until_the_first_closes()
    {
        var first = StorageContext.Open(Options());

        var error = Assert.Throws<StorageStartupException>(() => StorageContext.Open(Options()));
        Assert.Equal("instance-running", error.Code);

        first.Dispose();
        using var reopened = StorageContext.Open(Options());
        Assert.Equal(first.ProfileId, reopened.ProfileId);
    }

    [Fact]
    public void Reopen_keeps_identity_and_conflicting_data_dir_is_refused()
    {
        var original = StorageContext.Open(Options());
        var profileId = original.ProfileId;
        original.Dispose();

        var other = Path.Combine(_temp.Path, "other-data");
        var error = Assert.Throws<StorageStartupException>(() => StorageContext.Open(Options(dataDir: other)));
        Assert.Equal("data-dir-conflict", error.Code);
        Assert.False(Directory.Exists(other));

        using var reopened = StorageContext.Open(Options(dataDir: original.Paths.DataDir));
        Assert.Equal(profileId, reopened.ProfileId);
    }

    [Fact]
    public void Another_windows_user_cannot_open_the_profile()
    {
        StorageContext.Open(Options(sid: "S-1-5-21-1")).Dispose();

        var error = Assert.Throws<StorageStartupException>(() => StorageContext.Open(Options(sid: "S-1-5-21-2")));

        Assert.Equal("profile-mismatch", error.Code);
    }

    [Fact]
    public void Missing_bound_data_dir_is_reported_not_recreated()
    {
        var original = StorageContext.Open(Options());
        original.Dispose();
        Directory.Delete(original.Paths.DataDir, recursive: true);

        var error = Assert.Throws<StorageStartupException>(() => StorageContext.Open(Options()));

        Assert.Equal("data-dir-missing", error.Code);
        Assert.False(Directory.Exists(original.Paths.DataDir));
    }

    [Theory]
    [InlineData(@"relative\data")]
    [InlineData(@"\\server\share\data")]
    public void Data_dir_override_must_be_an_absolute_local_path(string path)
    {
        var error = Assert.Throws<StorageStartupException>(() => StorageContext.Open(Options(dataDir: path)));

        Assert.Equal("data-dir-invalid", error.Code);
    }

    [Fact]
    public void Data_dir_override_cannot_be_inside_the_program_directory()
    {
        var inside = Path.Combine(AppContext.BaseDirectory, "data");

        var error = Assert.Throws<StorageStartupException>(() => StorageContext.Open(Options(dataDir: inside)));

        Assert.Equal("data-dir-invalid", error.Code);
    }
}

public class MigratorTests : IDisposable
{
    private readonly TempDirectory _temp = new();

    private string ConnectionString => new SqliteConnectionStringBuilder
    {
        DataSource = Path.Combine(_temp.Path, "state.sqlite"),
        Pooling = false,
    }.ToString();

    private string Backups => Path.Combine(_temp.Path, "backups");

    private static readonly Migration V1 = new(1, "CREATE TABLE item (id INTEGER PRIMARY KEY, name TEXT NOT NULL);");
    private static readonly Migration V2 = new(2, "ALTER TABLE item ADD COLUMN note TEXT;");

    public void Dispose() => _temp.Dispose();

    private void Execute(string sql)
    {
        using var connection = new SqliteConnection(ConnectionString);
        connection.Open();
        using var command = connection.CreateCommand();
        command.CommandText = sql;
        command.ExecuteNonQuery();
    }

    private long Query(string sql)
    {
        using var connection = new SqliteConnection(ConnectionString);
        connection.Open();
        using var command = connection.CreateCommand();
        command.CommandText = sql;
        return Convert.ToInt64(command.ExecuteScalar());
    }

    [Fact]
    public void Fresh_database_is_migrated_without_a_backup()
    {
        new Migrator([V1, V2]).Migrate(ConnectionString, Backups);

        Assert.Equal(2, Query("PRAGMA user_version"));
        Assert.False(Directory.Exists(Backups));
    }

    [Fact]
    public void Upgrading_existing_data_writes_a_verified_backup_first()
    {
        new Migrator([V1]).Migrate(ConnectionString, Backups);
        Execute("INSERT INTO item (name) VALUES ('keep')");

        new Migrator([V1, V2]).Migrate(ConnectionString, Backups);

        Assert.Equal(2, Query("PRAGMA user_version"));
        var backupConnection = new SqliteConnectionStringBuilder
        {
            DataSource = Path.Combine(Backups, Migrator.BackupFileName),
            Pooling = false,
        }.ToString();
        using var backup = new SqliteConnection(backupConnection);
        backup.Open();
        using var command = backup.CreateCommand();
        command.CommandText = "SELECT (SELECT COUNT(*) FROM item), (SELECT * FROM pragma_user_version)";
        using var reader = command.ExecuteReader();
        Assert.True(reader.Read());
        Assert.Equal(1, reader.GetInt64(0));
        Assert.Equal(1, reader.GetInt64(1));
    }

    [Fact]
    public void Failed_migration_rolls_back_and_keeps_data()
    {
        new Migrator([V1]).Migrate(ConnectionString, Backups);
        Execute("INSERT INTO item (name) VALUES ('keep')");
        var broken = new Migration(2, "ALTER TABLE item ADD COLUMN note TEXT; SELECT * FROM missing_table;");

        var error = Assert.Throws<StorageStartupException>(() => new Migrator([V1, broken]).Migrate(ConnectionString, Backups));

        Assert.Equal("migration-failed", error.Code);
        Assert.IsType<SqliteException>(error.InnerException);
        Assert.True(File.Exists(Path.Combine(Backups, Migrator.BackupFileName)));
        Assert.Equal(1, Query("PRAGMA user_version"));
        Assert.Equal(1, Query("SELECT COUNT(*) FROM item"));
        Assert.Equal(0, Query("SELECT COUNT(*) FROM pragma_table_info('item') WHERE name = 'note'"));
    }

    [Fact]
    public void Database_from_a_newer_version_is_refused_untouched()
    {
        new Migrator([V1, V2]).Migrate(ConnectionString, Backups);

        var error = Assert.Throws<StorageStartupException>(() => new Migrator([V1]).Migrate(ConnectionString, Backups));

        Assert.Equal("database-too-new", error.Code);
        Assert.Equal(2, Query("PRAGMA user_version"));
    }

    [Fact]
    public void A_migration_that_fails_part_way_leaves_the_database_at_the_last_step_that_worked()
    {
        new Migrator([V1]).Migrate(ConnectionString, Backups);
        Execute("INSERT INTO item (name) VALUES ('keep')");
        var third = new Migration(3, "CREATE TABLE extra (id INTEGER PRIMARY KEY); SELECT * FROM missing_table;");

        var error = Assert.Throws<StorageStartupException>(() => new Migrator([V1, V2, third]).Migrate(ConnectionString, Backups));

        Assert.Equal("migration-failed", error.Code);
        Assert.Contains("version 2", error.Message);
        Assert.Equal(2, Query("PRAGMA user_version"));
        Assert.Equal(1, Query("SELECT COUNT(*) FROM item"));
        Assert.Equal(0, Query("SELECT COUNT(*) FROM sqlite_master WHERE name = 'extra'"));
        Assert.True(File.Exists(Path.Combine(Backups, Migrator.BackupFileName)));
    }

    [Fact]
    public void When_the_backup_cannot_be_written_the_upgrade_does_not_start_and_the_database_is_untouched()
    {
        new Migrator([V1]).Migrate(ConnectionString, Backups);
        Execute("INSERT INTO item (name) VALUES ('keep')");
        // A file where the backup folder should be stands in for a full or unwritable disk.
        File.WriteAllText(Backups, "not a folder");

        var error = Assert.Throws<StorageStartupException>(() => new Migrator([V1, V2]).Migrate(ConnectionString, Backups));

        Assert.Equal("backup-failed", error.Code);
        Assert.Equal(1, Query("PRAGMA user_version"));
        Assert.Equal(1, Query("SELECT COUNT(*) FROM item"));
    }

    [Fact]
    public void A_file_that_is_not_a_database_is_reported_and_left_as_it_is()
    {
        File.WriteAllText(Path.Combine(_temp.Path, "state.sqlite"), "this is not a database, just some text that is long enough to look like one");

        var error = Assert.Throws<StorageStartupException>(() => new Migrator([V1]).Migrate(ConnectionString, Backups));

        Assert.Equal("database-unreadable", error.Code);
        Assert.StartsWith("this is not a database", File.ReadAllText(Path.Combine(_temp.Path, "state.sqlite")));
    }
}

public class InstanceHandoffTests : IDisposable
{
    private readonly TempDirectory _temp = new();

    public void Dispose() => _temp.Dispose();

    [Fact]
    public void Instance_lock_exposes_owner_metadata_while_blocking_second_instance()
    {
        var lockPath = Path.Combine(_temp.Path, "instance.lock");
        using var held = InstanceLock.Acquire(lockPath);
        held.UpdateUrl("http://127.0.0.1:5180");

        var error = Assert.Throws<StorageStartupException>(() => InstanceLock.Acquire(lockPath));
        Assert.Equal("instance-running", error.Code);

        var owner = InstanceLock.TryReadOwner(lockPath);
        Assert.NotNull(owner);
        Assert.Equal(Environment.ProcessId, owner.Pid);
        Assert.Equal(AppInfo.Version, owner.Version);
        Assert.Equal("http://127.0.0.1:5180", owner.Url);
    }

    [Fact]
    public async Task Same_running_version_reopens_browser_without_prompting()
    {
        string? opened = null;
        var prompted = false;
        var stopped = false;

        var outcome = await InstanceHandoff.HandleAsync(
            currentVersion: "1.1.0",
            configuredUrl: "http://127.0.0.1:5180",
            lockPath: Path.Combine(_temp.Path, "instance.lock"),
            openBrowser: true,
            readOwner: () => new InstanceOwner(4242, "1.1.0", "http://127.0.0.1:5180", null),
            probeHealth: _ => Task.FromResult<HealthResponse?>(new HealthResponse("STLA-TDM", "1.1.0")),
            openUrl: url => opened = url,
            confirm: _ => { prompted = true; return true; },
            showMessage: _ => { },
            stopRunning: _ => { stopped = true; return true; });

        Assert.Equal(HandoffOutcome.AlreadyHandled, outcome);
        Assert.Equal("http://127.0.0.1:5180", opened);
        Assert.False(prompted);
        Assert.False(stopped);
    }

    [Fact]
    public async Task Different_running_version_prompts_and_stops_old_instance_when_confirmed()
    {
        string? opened = null;
        string? promptText = null;
        int? stoppedPid = -1;

        var outcome = await InstanceHandoff.HandleAsync(
            currentVersion: "1.1.0",
            configuredUrl: "http://127.0.0.1:5180",
            lockPath: Path.Combine(_temp.Path, "instance.lock"),
            openBrowser: true,
            readOwner: () => null, // Simulates older 1.0.3 holding FileShare.None
            probeHealth: _ => Task.FromResult<HealthResponse?>(new HealthResponse("STLA-TDM", "1.0.3")),
            openUrl: url => opened = url,
            confirm: text => { promptText = text; return true; },
            showMessage: _ => { },
            stopRunning: pid => { stoppedPid = pid; return true; });

        Assert.Equal(HandoffOutcome.RetryStartup, outcome);
        Assert.Null(opened);
        Assert.NotNull(promptText);
        Assert.Contains("1.0.3", promptText);
        Assert.Contains("1.1.0", promptText);
        Assert.Null(stoppedPid);
    }

    [Fact]
    public async Task Different_running_version_does_not_open_stale_browser_when_declined()
    {
        string? opened = null;
        var stopped = false;

        var outcome = await InstanceHandoff.HandleAsync(
            currentVersion: "1.1.0",
            configuredUrl: "http://127.0.0.1:5180",
            lockPath: Path.Combine(_temp.Path, "instance.lock"),
            openBrowser: true,
            readOwner: () => null,
            probeHealth: _ => Task.FromResult<HealthResponse?>(new HealthResponse("STLA-TDM", "1.0.3")),
            openUrl: url => opened = url,
            confirm: _ => false,
            showMessage: _ => { },
            stopRunning: _ => { stopped = true; return true; });

        Assert.Equal(HandoffOutcome.AlreadyHandled, outcome);
        Assert.Null(opened);
        Assert.False(stopped);
    }

    [Fact]
    public async Task Headless_launch_exits_without_ui_or_stopping()
    {
        var anyUiOrAction = false;

        var outcome = await InstanceHandoff.HandleAsync(
            currentVersion: "1.1.0",
            configuredUrl: "http://127.0.0.1:5180",
            lockPath: Path.Combine(_temp.Path, "instance.lock"),
            openBrowser: false,
            readOwner: () => { anyUiOrAction = true; return null; },
            probeHealth: _ => { anyUiOrAction = true; return Task.FromResult<HealthResponse?>(null); },
            openUrl: _ => anyUiOrAction = true,
            confirm: _ => { anyUiOrAction = true; return true; },
            showMessage: _ => anyUiOrAction = true,
            stopRunning: _ => { anyUiOrAction = true; return true; });

        Assert.Equal(HandoffOutcome.AlreadyHandled, outcome);
        Assert.False(anyUiOrAction);
    }

    [Fact]
    public async Task Failed_stop_shows_manual_task_manager_message()
    {
        string? errorMessage = null;

        var outcome = await InstanceHandoff.HandleAsync(
            currentVersion: "1.1.0",
            configuredUrl: "http://127.0.0.1:5180",
            lockPath: Path.Combine(_temp.Path, "instance.lock"),
            openBrowser: true,
            readOwner: () => new InstanceOwner(9999, "1.0.3", "http://127.0.0.1:5180", null),
            probeHealth: _ => Task.FromResult<HealthResponse?>(new HealthResponse("STLA-TDM", "1.0.3")),
            openUrl: _ => { },
            confirm: _ => true,
            showMessage: msg => errorMessage = msg,
            stopRunning: _ => false);

        Assert.Equal(HandoffOutcome.AlreadyHandled, outcome);
        Assert.NotNull(errorMessage);
        Assert.Contains("Task Manager", errorMessage);
    }
}