import { randomBytes, createHash } from 'node:crypto';

export class SessionService {
    constructor(
        sessionRepository,
        userRepository,
        {
            ttlMs = 24 * 60 * 60 * 1000,
            now = Date.now
        } = {}
    ) {
        this.sessionRepository = sessionRepository;
        this.userRepository = userRepository;
        this.ttlMs = ttlMs;
        this.now = now;
    }

    generateToken() {
        return randomBytes(32).toString('base64url');
    }

    hashToken(token) {
        return createHash('sha256')
            .update(token)
            .digest('hex');
    }

    isValidToken(token) {
        return typeof token === 'string' &&
            /^[A-Za-z0-9_-]{43}$/.test(token);
    }

    async create(userId) {
        const token = this.generateToken();
        const createdAt = this.now();
        const expiresAt = createdAt + this.ttlMs;

        await this.sessionRepository.create({
            token_hash: this.hashToken(token),
            user_id: userId,
            created_at: createdAt,
            expires_at: expiresAt
        });

        return {
            token,
            expiresAt
        };
    }

    async resolve(token) {
        if (!this.isValidToken(token)) {
            return null;
        }

        const tokenHash = this.hashToken(token);

        const session =
            await this.sessionRepository
                .findByTokenHash(tokenHash);

        if (!session) {
            return null;
        }

        if (session.expires_at <= this.now()) {
            await this.sessionRepository
                .deleteByTokenHash(tokenHash);

            return null;
        }

        return await this.userRepository.findById(
            session.user_id
        );
    }

    async revoke(token) {
        if (!this.isValidToken(token)) {
            return false;
        }

        return await this.sessionRepository
            .deleteByTokenHash(this.hashToken(token));
    }
}