CREATE TABLE local_activity (
    id INTEGER PRIMARY KEY,
    account_id TEXT NOT NULL REFERENCES local_account(id),
    occurred_at TEXT NOT NULL,
    action TEXT NOT NULL,
    status INTEGER NOT NULL
);

CREATE INDEX local_activity_account_id ON local_activity(account_id, id DESC);
