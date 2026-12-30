import test from 'node:test';
import assert from 'node:assert/strict';

import { openDatabase } from '../scripts/sqlite.mjs';
import { UserRepository } from '../src/userRepository.mjs';

function createFirebaseUser(email, uid) {
    return {
        id: crypto.randomUUID(),
        email,
        display_name: 'Firebase User',
        external_id: uid,
        created_at: Date.now()
    };
}

test('Firebase user can be created and retrieved by UID', async () => {
    const db = openDatabase(':memory:');

    try {
        const repository = new UserRepository(db);

        const user = createFirebaseUser(
            'owner@example.com',
            'firebase-uid-123'
        );

        assert.equal(
            await repository.createFirebaseUser(user),
            true
        );

        const stored = await repository.findByFirebaseUid(
            user.external_id
        );

        assert.equal(stored.id, user.id);
        assert.equal(stored.email, user.email);

        const raw = await repository.findByEmail(user.email);

        assert.equal(raw.password_hash, '');
    } finally {
        db.close();
    }
});

test('Firebase identities cannot be duplicated', async () => {
    const db = openDatabase(':memory:');

    try {
        const repository = new UserRepository(db);

        const first = createFirebaseUser(
            'owner@example.com',
            'firebase-uid-123'
        );

        const second = createFirebaseUser(
            'different@example.com',
            'firebase-uid-123'
        );

        assert.equal(
            await repository.createFirebaseUser(first),
            true
        );

        assert.equal(
            await repository.createFirebaseUser(second),
            false
        );
    } finally {
        db.close();
    }
});

test('Firebase account cannot overwrite an existing local account', async () => {
    const db = openDatabase(':memory:');

    try {
        const repository = new UserRepository(db);

        const localUser = {
            id: crypto.randomUUID(),
            email: 'owner@example.com',
            display_name: 'Local Owner',
            password_hash: 'existing-test-hash',
            created_at: Date.now()
        };

        assert.equal(
            await repository.create(localUser),
            true
        );

        const firebaseUser = createFirebaseUser(
            localUser.email,
            'firebase-uid-456'
        );

        assert.equal(
            await repository.createFirebaseUser(firebaseUser),
            false
        );

        const stored = await repository.findByEmail(
            localUser.email
        );

        assert.equal(stored.id, localUser.id);
        assert.equal(
            stored.password_hash,
            localUser.password_hash
        );

        assert.equal(
            await repository.findByFirebaseUid(
                firebaseUser.external_id
            ),
            null
        );
    } finally {
        db.close();
    }
});