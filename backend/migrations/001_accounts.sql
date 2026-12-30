CREATE TABLE accounts (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at BIGINT NOT NULL
);
CREATE TABLE sessions (
    digest TEXT PRIMARY KEY,
    owner TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    expires BIGINT NOT NULL
);
CREATE INDEX sessions_owner ON sessions(owner);
CREATE INDEX sessions_expiry ON sessions(expires);
CREATE TABLE cases (
    id TEXT PRIMARY KEY,
    owner TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    payload TEXT NOT NULL,
    revision INTEGER NOT NULL CHECK (revision > 0),
    updated_at BIGINT NOT NULL
);
CREATE INDEX cases_recent ON cases(owner, updated_at DESC);
CREATE TABLE auth_limits (
    bucket TEXT PRIMARY KEY,
    attempts INTEGER NOT NULL,
    expires BIGINT NOT NULL
);
CREATE INDEX limits_expiry ON auth_limits(expires);
