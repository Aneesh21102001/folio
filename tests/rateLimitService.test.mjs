import test from 'node:test';
import assert from 'node:assert/strict';

import { openDatabase } from '../scripts/sqlite.mjs';
import { RateLimitRepository } from '../src/rateLimitRepository.mjs';
import { RateLimitService } from '../src/rateLimitService.mjs';

function setup(t) {
    const db = openDatabase(':memory:');

    t.after(() => db.close());

    let currentTime = Date.now();

    const repository = new RateLimitRepository(db);

    const service = new RateLimitService(
        repository,
        {
            now: () => currentTime
        }
    );

    return {
        service,
        advanceTime(ms) {
            currentTime += ms;
        }
    };
}

const policy = {
    limit: 3,
    windowMs: 60000
};

test('rate limiter blocks requests exceeding the limit', async (t) => {
    const { service } = setup(t);

    for (let i = 0; i < 3; i++) {
        const result = await service.consume(
            'login-account',
            'aneesh@example.com',
            policy
        );

        assert.equal(result.allowed, true);
    }

    const blocked = await service.consume(
        'login-account',
        'aneesh@example.com',
        policy
    );

    assert.equal(blocked.allowed, false);
    assert.equal(blocked.remaining, 0);
    assert.ok(blocked.retryAfter > 0);
});

test('rate limit resets after expiration', async (t) => {
    const { service, advanceTime } = setup(t);

    for (let i = 0; i < 4; i++) {
        await service.consume(
            'login-account',
            'aneesh@example.com',
            policy
        );
    }

    advanceTime(60001);

    const result = await service.consume(
        'login-account',
        'aneesh@example.com',
        policy
    );

    assert.equal(result.allowed, true);
    assert.equal(result.remaining, 2);
});

test('rate limit buckets are isolated', async (t) => {
    const { service } = setup(t);

    for (let i = 0; i < 4; i++) {
        await service.consume(
            'login-account',
            'aneesh@example.com',
            policy
        );
    }

    const anotherUser = await service.consume(
        'login-account',
        'priya@example.com',
        policy
    );

    assert.equal(anotherUser.allowed, true);

    const anotherScope = await service.consume(
        'registration',
        'aneesh@example.com',
        policy
    );

    assert.equal(anotherScope.allowed, true);
});

test('expired rate limit records can be removed', async (t) => {
    const { service, advanceTime } = setup(t);

    await service.consume(
        'login-account',
        'aneesh@example.com',
        policy
    );

    assert.equal(await service.cleanup(), 0);

    advanceTime(60001);

    assert.equal(await service.cleanup(), 1);
    assert.equal(await service.cleanup(), 0);
});