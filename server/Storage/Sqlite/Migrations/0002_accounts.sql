CREATE TABLE local_account (
    id               TEXT PRIMARY KEY,
    username         TEXT NOT NULL UNIQUE COLLATE NOCASE,
    display_name     TEXT NOT NULL,
    password_hash    TEXT NOT NULL,
    preferred_locale TEXT,
    created_at       TEXT NOT NULL
) STRICT;

CREATE TABLE session (
    id         TEXT PRIMARY KEY,
    account_id TEXT NOT NULL REFERENCES local_account (id),
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    remember   INTEGER NOT NULL,
    revoked_at TEXT
) STRICT;

CREATE INDEX session_account ON session (account_id);
