export class SessionRepository {
    constructor(db) {
        this.db = db;
    }

    async create(session) {
        await this.db.prepare(`
            INSERT INTO sessions (
                token_hash,
                user_id,
                created_at,
                expires_at
            )
            VALUES (?, ?, ?, ?)
        `).bind(
            session.token_hash,
            session.user_id,
            session.created_at,
            session.expires_at
        ).run();
    }

    async findByTokenHash(tokenHash) {
        return await this.db.prepare(`
            SELECT
                token_hash,
                user_id,
                created_at,
                expires_at
            FROM sessions
            WHERE token_hash = ?
        `).bind(tokenHash).first();
    }

    async deleteByTokenHash(tokenHash) {
        const result = await this.db.prepare(`
            DELETE FROM sessions
            WHERE token_hash = ?
        `).bind(tokenHash).run();

        return result.meta.changes > 0;
    }

    async deleteExpired(now) {
        const result = await this.db.prepare(`
            DELETE FROM sessions
            WHERE expires_at <= ?
        `).bind(now).run();

        return result.meta.changes;
    }
}