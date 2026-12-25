import test from 'node:test';
import assert from 'node:assert/strict';

import { openDatabase } from '../scripts/sqlite.mjs';

import { UserRepository } from '../src/userRepository.mjs';
import { SessionRepository } from '../src/sessionRepository.mjs';
import { RateLimitRepository } from '../src/rateLimitRepository.mjs';
import { MaintenanceService } from '../src/maintenanceService.mjs';

test('maintenance removes expired records and preserves active records', async (t) => {
    const db = openDatabase(':memory:');

    t.after(() => db.close());

    const now = Date.now();

    const users = new UserRepository(db);
    const sessions = new SessionRepository(db);
    const rateLimits = new RateLimitRepository(db);

    const maintenance = new MaintenanceService(
        sessions,
        rateLimits,
        { now: () => now }
    );

    const userId = crypto.randomUUID();

    await users.create({
        id: userId,
        email: 'owner@example.com',
        display_name: 'Owner',
        password_hash: 'test-placeholder-hash',
        created_at: now - 10000
    });

    await sessions.create({
        token_hash: 'expired-session',
        user_id: userId,
        created_at: now - 10000,
        expires_at: now - 1000
    });

    await sessions.create({
        token_hash: 'active-session',
        user_id: userId,
        created_at: now - 1000,
        expires_at: now + 60000
    });

    await rateLimits.consume(
        'expired-rate-limit',
        now - 10000,
        now - 1000
    );

    await rateLimits.consume(
        'active-rate-limit',
        now,
        now + 60000
    );

    const result = await maintenance.run();

    assert.equal(result.expiredSessions, 1);
    assert.equal(result.expiredRateLimits, 1);

    assert.equal(
        await sessions.findByTokenHash('expired-session'),
        null
    );

    assert.ok(
        await sessions.findByTokenHash('active-session')
    );

    const remaining = await db.prepare(`
        SELECT COUNT(*) AS count
        FROM auth_rate_limits
    `).bind().first();

    assert.equal(remaining.count, 1);

    // Maintenance should be safe to run repeatedly.
    const secondRun = await maintenance.run();

    assert.deepEqual(secondRun, {
        expiredSessions: 0,
        expiredRateLimits: 0
    });
});