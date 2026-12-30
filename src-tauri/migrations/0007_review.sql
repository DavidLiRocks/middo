-- Neither table references the replaceable provider snapshot.
CREATE TABLE review_baselines (
    project INTEGER PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE
);
CREATE TABLE review_state (
    project INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    remote_id INTEGER NOT NULL,
    baseline TEXT,
    current_revision TEXT NOT NULL,
    reviewed TEXT,
    read_at_review TEXT,
    PRIMARY KEY(project,remote_id)
);

CREATE VIEW review_inbox AS
SELECT i.project, i.remote_id AS issue,
       json_extract(i.payload,'$.number') AS number,
       json_extract(i.payload,'$.title') AS title,
       json_extract(i.payload,'$.updated') AS updated,
       json_extract(i.payload,'$.closed') AS closed,
       CASE WHEN r.reviewed IS NOT NULL THEN 'Changed since review'
            WHEN r.baseline IS NULL THEN 'New'
            ELSE 'Changed' END AS reason
FROM issues i JOIN review_state r USING(project,remote_id)
JOIN projects p ON p.id=i.project
WHERE p.position IS NOT NULL
  AND r.current_revision IS NOT COALESCE(r.reviewed,r.baseline);
