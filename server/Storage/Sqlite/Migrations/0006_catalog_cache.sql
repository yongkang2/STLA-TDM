CREATE TABLE catalog_cache (
    id       INTEGER PRIMARY KEY CHECK (id = 1),
    json     TEXT NOT NULL,
    saved_at TEXT NOT NULL
) STRICT;
