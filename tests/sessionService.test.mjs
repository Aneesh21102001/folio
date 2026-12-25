import test from 'node:test';
import assert from 'node:assert/strict';

import { openDatabase } from '../scripts/sqlite.mjs';
import { UserRepository } from '../src/userRepository.mjs';
import { SessionRepository } from '../src/sessionRepository.mjs';
import { SessionService } from '../src/sessionService.mjs';

async function setup(t) {
    const db = openDatabase(':memory:');

    t.after(() => db.close());

    const userRepository = new UserRepository(db);
    const sessionRepository = new SessionRepository(db);

    let currentTime = Date.now();

    const service = new SessionService(
        sessionRepository,
        userRepository,
        {
            ttlMs: 1000,
            now: () => currentTime
        }
    );

    const user = {
        id: crypto.randomUUID(),
        email: 'aneesh@example.com',
        display_name: 'Aneesh',
        password_hash: 'test-placeholder-hash',
        created_at: currentTime
    };

    await userRepository.create(user);

    return {
        db,
        service,
        user,
        advanceTime(ms) {
            currentTime += ms;
        }
    };
}

test('session creates and resolves authenticated user', async (t) => {
    const { db, service, user } = await setup(t);

    const session = await service.create(user.id);

    assert.ok(session.token);
    assert.equal(session.token.length, 43);

    const resolvedUser = await service.resolve(session.token);

    assert.equal(resolvedUser.id, user.id);
    assert.equal(resolvedUser.email, user.email);
    assert.equal(resolvedUser.password_hash, undefined);

    const stored = await db.prepare(`
        SELECT token_hash
        FROM sessions
        WHERE user_id = ?
    `).bind(user.id).first();

    assert.equal(stored.token_hash.length, 64);
    assert.notEqual(stored.token_hash, session.token);
});

test('expired session cannot authenticate user', async (t) => {
    const { service, user, advanceTime } = await setup(t);

    const session = await service.create(user.id);

    advanceTime(1001);

    const resolvedUser = await service.resolve(session.token);

    assert.equal(resolvedUser, null);
});

test('revoked and invalid sessions cannot authenticate user', async (t) => {
    const { service, user } = await setup(t);

    const session = await service.create(user.id);

    assert.equal(await service.revoke(session.token), true);

    assert.equal(await service.resolve(session.token), null);
    assert.equal(await service.resolve('invalid-token'), null);
    assert.equal(await service.resolve(null), null);
    assert.equal(await service.resolve('a'.repeat(43)), null);
});