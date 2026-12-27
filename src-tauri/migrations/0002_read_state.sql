-- A cache rebuild must never establish a second reading baseline.
CREATE TABLE read_baselines (
    project INTEGER PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE
);
INSERT INTO read_baselines SELECT project FROM sync_state;

CREATE TABLE read_state (
    project INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    remote_id INTEGER NOT NULL,
    revision TEXT NOT NULL,
    PRIMARY KEY (project, remote_id)
);

-- Pre-upgrade rows are fingerprinted by Rust before opening the workspace.
ALTER TABLE issues ADD COLUMN revision TEXT;
CREATE VIEW issue_read_status AS
SELECT i.project, i.remote_id, i.payload, i.revision,
       r.revision IS NOT i.revision AS unread
FROM issues i LEFT JOIN read_state r USING (project, remote_id);
