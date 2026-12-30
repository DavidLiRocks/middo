-- Only the Local profile uses these bindings. The CLI owns the credential.
CREATE TABLE cli_connections (
    provider TEXT PRIMARY KEY NOT NULL CHECK (provider IN ('github', 'gitlab')),
    host TEXT NOT NULL,
    account_id INTEGER NOT NULL CHECK (account_id > 0)
);
