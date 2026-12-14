-- Older sessions can still recover directories already in upload_entry.
ALTER TABLE upload_session ADD COLUMN source_json TEXT;
