using StlaTdm.Api.Storage.Sqlite;

namespace StlaTdm.Api.Features.Identity;

public sealed record SessionTicket(string Id, DateTimeOffset ExpiresAt);

// Server-side session records make persistent "remember me" cookies revocable.
public sealed class SessionStore(StateDatabase database, TimeProvider time)
{
    public static readonly TimeSpan RememberedLifetime = TimeSpan.FromDays(30);
    public static readonly TimeSpan SessionLifetime = TimeSpan.FromHours(12);

    public SessionTicket Create(string accountId, bool remember)
    {
        var now = time.GetUtcNow();
        var ticket = new SessionTicket(Guid.NewGuid().ToString("N"), now + (remember ? RememberedLifetime : SessionLifetime));
        using var connection = database.OpenConnection();
        using var command = connection.CreateCommand();
        command.CommandText = """
            INSERT INTO session (id, account_id, created_at, expires_at, remember)
            VALUES ($id, $accountId, $createdAt, $expiresAt, $remember)
            """;
        command.Parameters.AddWithValue("$id", ticket.Id);
        command.Parameters.AddWithValue("$accountId", accountId);
        command.Parameters.AddWithValue("$createdAt", now.ToString("O"));
        command.Parameters.AddWithValue("$expiresAt", ticket.ExpiresAt.ToString("O"));
        command.Parameters.AddWithValue("$remember", remember ? 1 : 0);
        command.ExecuteNonQuery();
        return ticket;
    }

    public bool IsActive(string sessionId)
    {
        using var connection = database.OpenConnection();
        using var command = connection.CreateCommand();
        command.CommandText = "SELECT 1 FROM session WHERE id = $id AND revoked_at IS NULL AND expires_at > $now";
        command.Parameters.AddWithValue("$id", sessionId);
        command.Parameters.AddWithValue("$now", time.GetUtcNow().ToString("O"));
        return command.ExecuteScalar() is not null;
    }

    public void Revoke(string sessionId)
    {
        using var connection = database.OpenConnection();
        using var command = connection.CreateCommand();
        command.CommandText = "UPDATE session SET revoked_at = $now WHERE id = $id AND revoked_at IS NULL";
        command.Parameters.AddWithValue("$id", sessionId);
        command.Parameters.AddWithValue("$now", time.GetUtcNow().ToString("O"));
        command.ExecuteNonQuery();
    }
}
