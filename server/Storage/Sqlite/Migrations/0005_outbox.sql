CREATE TABLE draft (
    id         TEXT PRIMARY KEY,
    account_id TEXT NOT NULL REFERENCES local_account (id),
    target_id  TEXT NOT NULL,
    kind       TEXT NOT NULL,
    payload    TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE (account_id, target_id)
) STRICT;

-- One row per unpublished change. op_id is the idempotency key used on the shared publish log.
CREATE TABLE outbox (
    op_id           TEXT PRIMARY KEY,
    account_id      TEXT NOT NULL REFERENCES local_account (id),
    member_id       TEXT,
    scope           TEXT NOT NULL,
    action          TEXT NOT NULL,
    target_id       TEXT NOT NULL,
    base_version    INTEGER NOT NULL,
    payload         TEXT NOT NULL,
    status          TEXT NOT NULL CHECK (status IN ('pending', 'blocked', 'conflict', 'published')),
    attempts        INTEGER NOT NULL DEFAULT 0,
    last_error_code TEXT,
    receipt_seq     INTEGER,
    created_at      TEXT NOT NULL,
    updated_at      TEXT NOT NULL
) STRICT;

CREATE INDEX outbox_status ON outbox (account_id, status, created_at);
CREATE INDEX outbox_scope ON outbox (scope, status, created_at);
