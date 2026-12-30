import { createHash } from 'node:crypto';

export class RateLimitService {
    constructor(
        repository,
        { now = Date.now } = {}
    ) {
        this.repository = repository;
        this.now = now;
    }

    createBucketKey(scope, identifier) {
        return createHash('sha256')
            .update(JSON.stringify([scope, identifier]))
            .digest('hex');
    }

    async consume(
        scope,
        identifier,
        { limit, windowMs }
    ) {
        if (
            !Number.isInteger(limit) ||
            limit < 1 ||
            !Number.isSafeInteger(windowMs) ||
            windowMs < 1
        ) {
            throw new Error(
                'Invalid rate limit configuration.'
            );
        }

        const now = this.now();

        const bucketKey = this.createBucketKey(
            scope,
            identifier
        );

        const result = await this.repository.consume(
            bucketKey,
            now,
            now + windowMs
        );

        const allowed = result.attempts <= limit;

        return {
            allowed,

            remaining: Math.max(
                0,
                limit - result.attempts
            ),

            retryAfter: allowed
                ? 0
                : Math.max(
                    1,
                    Math.ceil(
                        (result.expires_at - now) / 1000
                    )
                )
        };
    }

    async cleanup() {
        return this.repository.deleteExpired(this.now());
    }
}