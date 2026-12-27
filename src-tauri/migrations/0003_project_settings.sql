-- A NULL position retains identity and personal reading history after removal.
ALTER TABLE projects ADD COLUMN position INTEGER;
ALTER TABLE projects ADD COLUMN alias TEXT;
ALTER TABLE projects ADD COLUMN generation INTEGER NOT NULL DEFAULT 0;
UPDATE projects SET position=id;
CREATE TABLE directory_links (
    project INTEGER PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
    path TEXT NOT NULL,
    remote TEXT NOT NULL
);
