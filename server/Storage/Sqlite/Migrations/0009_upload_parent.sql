-- An upload belongs to a test or to a resource folder of the vehicle model.
ALTER TABLE upload_session RENAME COLUMN experiment_id TO parent_id;
ALTER TABLE upload_session ADD COLUMN parent_kind TEXT NOT NULL DEFAULT 'experiment' CHECK (parent_kind IN ('experiment', 'folder'));
