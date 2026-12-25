export class RateLimitRepository {
    constructor(db) {
        this.db = db;
    }

    async consume(bucketKey, now, expiresAt) {
        return await this.db.prepare(`
            INSERT INTO auth_rate_limits (
                bucket_key,
                attempts,
                expires_at
            )
            VALUES (?, 1, ?)

            ON CONFLICT(bucket_key)
            DO UPDATE SET
                attempts = CASE
                    WHEN auth_rate_limits.expires_at <= ?
                    THEN 1
                    ELSE auth_rate_limits.attempts + 1
                END,

                expires_at = CASE
                    WHEN auth_rate_limits.expires_at <= ?
                    THEN excluded.expires_at
                    ELSE auth_rate_limits.expires_at
                END

            RETURNING attempts, expires_at
        `).bind(
            bucketKey,
            expiresAt,
            now,
            now
        ).first();
    }

    async deleteExpired(now) {
        const result = await this.db.prepare(`
            DELETE FROM auth_rate_limits
            WHERE expires_at <= ?
        `).bind(now).run();

        return result.meta.changes;
    }
}