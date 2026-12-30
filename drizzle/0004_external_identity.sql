ALTER TABLE users
ADD COLUMN auth_provider TEXT NOT NULL DEFAULT 'local'
CHECK (auth_provider IN ('local', 'firebase'));

ALTER TABLE users
ADD COLUMN external_id TEXT
CHECK (
    (
        auth_provider = 'local'
        AND external_id IS NULL
    )
    OR
    (
        auth_provider = 'firebase'
        AND external_id IS NOT NULL
        AND length(external_id) > 0
        AND password_hash = ''
    )
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_external_identity
ON users(auth_provider, external_id)
WHERE external_id IS NOT NULL;