CREATE TABLE experiment_index (
    project_id     TEXT NOT NULL,
    id             TEXT NOT NULL,
    category_id    TEXT NOT NULL,
    name           TEXT NOT NULL,
    test_date      TEXT NOT NULL,
    vin            TEXT NOT NULL,
    vehicle_model  TEXT NOT NULL,
    executor_id    TEXT NOT NULL,
    registered_by  TEXT NOT NULL,
    created_at     TEXT NOT NULL,
    updated_at     TEXT NOT NULL,
    validity       TEXT NOT NULL,
    battery_config TEXT,
    comment        TEXT,
    dataset        TEXT,
    legacy_url     TEXT,
    version        INTEGER NOT NULL,
    PRIMARY KEY (project_id, id)
) STRICT;

CREATE INDEX experiment_category_vin ON experiment_index (project_id, category_id, vin);
CREATE INDEX experiment_category_date ON experiment_index (project_id, category_id, test_date, id);

-- Highest published receipt already folded into the index, per scope.
CREATE TABLE scope_cursor (
    scope TEXT PRIMARY KEY,
    seq   INTEGER NOT NULL
) STRICT;
