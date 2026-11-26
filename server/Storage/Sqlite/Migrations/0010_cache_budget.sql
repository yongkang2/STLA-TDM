-- The index can be rebuilt from the shared drive, so it is kept within a budget by dropping the projects used least recently.
ALTER TABLE scope_cursor ADD COLUMN last_access TEXT NOT NULL DEFAULT '';
ALTER TABLE scope_cursor ADD COLUMN approx_bytes INTEGER NOT NULL DEFAULT 0;
ALTER TABLE scope_cursor ADD COLUMN tests INTEGER NOT NULL DEFAULT 0;
