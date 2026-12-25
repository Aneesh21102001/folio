import test from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../scripts/sqlite.mjs';
import { UserRepository } from '../src/userRepository.mjs';

test('user repository creates and retrieves users', async (t) => {
    const db = openDatabase(':memory:');

    t.after(() => db.close());

    const repository = new UserRepository(db);

    const user = {
        id: crypto.randomUUID(),
        email: 'aneesh@example.com',
        display_name: 'Aneesh',
        password_hash: 'test-placeholder-hash',
        created_at: Date.now()
    };

    const created = await repository.create(user);

    assert.equal(created, true);

    const byEmail = await repository.findByEmail(user.email);

    assert.deepEqual({ ...byEmail }, user);

    const byId = await repository.findById(user.id);

    assert.equal(byId.email, user.email);
    assert.equal(byId.display_name, user.display_name);

    // Public profile must not expose the password hash.
    assert.equal('password_hash' in byId, false);

    assert.equal(await repository.emailExists(user.email), true);

    assert.equal(
        await repository.emailExists('unknown@example.com'),
        false
    );
});

test('user repository prevents duplicate emails', async (t) => {
    const db = openDatabase(':memory:');

    t.after(() => db.close());

    const repository = new UserRepository(db);

    const user = {
        id: crypto.randomUUID(),
        email: 'aneesh@example.com',
        display_name: 'Aneesh',
        password_hash: 'test-placeholder-hash',
        created_at: Date.now()
    };

    assert.equal(await repository.create(user), true);

    const duplicateUser = {
        ...user,
        id: crypto.randomUUID(),
        email: 'ANEESH@example.com'
    };

    assert.equal(
        await repository.create(duplicateUser),
        false
    );
});