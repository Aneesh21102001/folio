CREATE TABLE IF NOT EXISTS auth_rate_limits (
    bucket_key TEXT PRIMARY KEY,

    attempts INTEGER NOT NULL
        CHECK (attempts >= 1),

    expires_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_rate_limits_expires_at
ON auth_rate_limits(expires_at);