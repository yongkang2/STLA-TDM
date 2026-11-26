CREATE TABLE workspace (
    id            INTEGER PRIMARY KEY CHECK (id = 1),
    shared_path   TEXT NOT NULL,
    configured_by TEXT NOT NULL REFERENCES local_account (id),
    configured_at TEXT NOT NULL
) STRICT;
