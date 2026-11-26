CREATE TABLE team_cache (
    account_id   TEXT PRIMARY KEY REFERENCES local_account (id),
    state        TEXT NOT NULL,
    role         TEXT,
    member_id    TEXT,
    display_name TEXT,
    verified_at  TEXT NOT NULL
) STRICT;
