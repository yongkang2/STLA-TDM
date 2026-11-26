ALTER TABLE experiment_index ADD COLUMN directory_name TEXT NOT NULL DEFAULT '';
ALTER TABLE experiment_index ADD COLUMN attachment_count INTEGER NOT NULL DEFAULT 0;

-- Uploads in progress on this computer. Original files go straight to the shared drive; only these rows are local.
CREATE TABLE upload_session (
    item_id       TEXT PRIMARY KEY,
    account_id    TEXT NOT NULL REFERENCES local_account (id),
    project_id    TEXT NOT NULL,
    experiment_id TEXT NOT NULL,
    root_name     TEXT NOT NULL,
    kind          TEXT NOT NULL CHECK (kind IN ('file', 'directory')),
    comment       TEXT,
    state         TEXT NOT NULL CHECK (state IN ('staging', 'ready', 'published', 'failed')),
    error_code    TEXT,
    created_at    TEXT NOT NULL,
    updated_at    TEXT NOT NULL
) STRICT;

CREATE TABLE upload_entry (
    item_id    TEXT NOT NULL REFERENCES upload_session (item_id),
    rel_path   TEXT NOT NULL,
    entry_kind TEXT NOT NULL CHECK (entry_kind IN ('file', 'directory')),
    size       INTEGER NOT NULL,
    sha256     TEXT,
    PRIMARY KEY (item_id, rel_path)
) STRICT;
