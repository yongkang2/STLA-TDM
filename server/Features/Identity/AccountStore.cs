using Microsoft.Data.Sqlite;
using StlaTdm.Api.Storage.Sqlite;

namespace StlaTdm.Api.Features.Identity;

public sealed record Account(string Id, string Username, string DisplayName, string PasswordHash, string? PreferredLocale);

public sealed class UsernameTakenException : Exception;

public sealed class AccountStore(StateDatabase database, TimeProvider time)
{
    public Account Create(string username, string displayName, string passwordHash)
    {
        var id = Guid.NewGuid().ToString("D");
        using var connection = database.OpenConnection();
        using var command = connection.CreateCommand();
        command.CommandText = """
            INSERT INTO local_account (id, username, display_name, password_hash, created_at)
            VALUES ($id, $username, $displayName, $hash, $createdAt)
            """;
        command.Parameters.AddWithValue("$id", id);
        command.Parameters.AddWithValue("$username", username);
        command.Parameters.AddWithValue("$displayName", displayName);
        command.Parameters.AddWithValue("$hash", passwordHash);
        command.Parameters.AddWithValue("$createdAt", time.GetUtcNow().ToString("O"));
        try
        {
            command.ExecuteNonQuery();
        }
        catch (SqliteException e) when (e.SqliteExtendedErrorCode == 2067)
        {
            throw new UsernameTakenException();
        }
        return new Account(id, username, displayName, passwordHash, null);
    }

    public Account? FindByUsername(string username) => Find("username = $value", username);

    public Account? FindById(string id) => Find("id = $value", id);

    public void SetPreferredLocale(string id, string locale) => Execute(
        "UPDATE local_account SET preferred_locale = $value WHERE id = $id", id, locale);

    public void SetPasswordHash(string id, string hash) => Execute(
        "UPDATE local_account SET password_hash = $value WHERE id = $id", id, hash);

    public List<Account> All()
    {
        using var connection = database.OpenConnection();
        using var command = connection.CreateCommand();
        command.CommandText = "SELECT id, username, display_name, password_hash, preferred_locale FROM local_account ORDER BY created_at";
        using var reader = command.ExecuteReader();
        var all = new List<Account>();
        while (reader.Read())
        {
            all.Add(new Account(reader.GetString(0), reader.GetString(1), reader.GetString(2), reader.GetString(3), reader.IsDBNull(4) ? null : reader.GetString(4)));
        }
        return all;
    }

    private Account? Find(string where, string value)
    {
        using var connection = database.OpenConnection();
        using var command = connection.CreateCommand();
        command.CommandText = $"SELECT id, username, display_name, password_hash, preferred_locale FROM local_account WHERE {where}";
        command.Parameters.AddWithValue("$value", value);
        using var reader = command.ExecuteReader();
        return reader.Read()
            ? new Account(reader.GetString(0), reader.GetString(1), reader.GetString(2), reader.GetString(3), reader.IsDBNull(4) ? null : reader.GetString(4))
            : null;
    }

    private void Execute(string sql, string id, string value)
    {
        using var connection = database.OpenConnection();
        using var command = connection.CreateCommand();
        command.CommandText = sql;
        command.Parameters.AddWithValue("$id", id);
        command.Parameters.AddWithValue("$value", value);
        command.ExecuteNonQuery();
    }
}
