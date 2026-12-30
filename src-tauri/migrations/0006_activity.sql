CREATE TABLE issue_activity (
    project INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    issue INTEGER NOT NULL,
    payload TEXT NOT NULL,
    PRIMARY KEY(project, issue)
);
