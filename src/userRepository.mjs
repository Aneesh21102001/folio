export class UserRepository {
    constructor(db) {
        this.db = db;
    }

    async create(user) {
        const result = await this.db.prepare(`
            INSERT INTO users (
                id,
                email,
                display_name,
                password_hash,
                created_at
            )
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(email) DO NOTHING
        `).bind(
            user.id,
            user.email,
            user.display_name,
            user.password_hash,
            user.created_at
        ).run();

        return result.meta.changes === 1;
    }

    async findByEmail(email) {
        return this.db.prepare(`
            SELECT
                id,
                email,
                display_name,
                password_hash,
                created_at
            FROM users
            WHERE email = ?
        `).bind(email).first();
    }

    async findById(id) {
        return this.db.prepare(`
            SELECT
                id,
                email,
                display_name,
                created_at
            FROM users
            WHERE id = ?
        `).bind(id).first();
    }

    async emailExists(email) {
        const result = await this.db.prepare(`
            SELECT 1 AS found
            FROM users
            WHERE email = ?
        `).bind(email).first();

        return result !== null;
    }

    async createFirebaseUser(user) {
        const result = await this.db.prepare(`
            INSERT INTO users (
                id,
                email,
                display_name,
                password_hash,
                created_at,
                auth_provider,
                external_id
            )
            VALUES (?, ?, ?, '', ?, 'firebase', ?)
            ON CONFLICT DO NOTHING
        `).bind(
            user.id,
            user.email,
            user.display_name,
            user.created_at,
            user.external_id
        ).run();

        return result.meta.changes === 1;
    }

    async findByFirebaseUid(uid) {
        return this.db.prepare(`
            SELECT
                id,
                email,
                display_name,
                created_at
            FROM users
            WHERE auth_provider = 'firebase'
            AND external_id = ?
        `).bind(uid).first();
    }
}