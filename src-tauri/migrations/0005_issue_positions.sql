-- Personal positions outlive replacement of the provider snapshot.
CREATE TABLE issue_positions (
    project INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    issue INTEGER NOT NULL,
    milestone INTEGER,
    closed INTEGER NOT NULL,
    position INTEGER NOT NULL,
    PRIMARY KEY (project,issue)
);
