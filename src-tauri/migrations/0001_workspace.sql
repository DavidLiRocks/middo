CREATE TABLE projects (
    id INTEGER PRIMARY KEY,
    host TEXT NOT NULL,
    remote_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    UNIQUE(host,remote_id)
);
CREATE TABLE issues (
    project INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    remote_id INTEGER NOT NULL,
    payload TEXT NOT NULL,
    PRIMARY KEY(project,remote_id)
);
CREATE TABLE milestones (
    project INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    remote_id INTEGER NOT NULL,
    payload TEXT NOT NULL,
    PRIMARY KEY(project,remote_id)
);
CREATE TABLE sync_state (
    project INTEGER PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
    refreshed INTEGER NOT NULL,
    full_at INTEGER NOT NULL,
    cursor INTEGER NOT NULL
);
