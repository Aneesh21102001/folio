import test from 'node:test';
import assert from 'node:assert/strict';

import { openDatabase } from '../scripts/sqlite.mjs';
import { UserRepository } from '../src/userRepository.mjs';
import { AuthService } from '../src/authService.mjs';
import { HttpError } from '../src/domain.mjs';

const registration = {
    email: 'owner@example.com',
    password: 'TestPassword123',
    displayName: 'Owner'
};

const identity = {
    uid: 'firebase-uid-123',
    email: 'owner@example.com',
    displayName: 'Owner',
    emailVerified: true,
    idToken: 'internal-test-token'
};

function setup(t, overrides = {}) {
    const db = openDatabase(':memory:');

    t.after(() => db.close());

    const repository = new UserRepository(db);

    const passwordHasher = {
        isValidInput: password =>
            typeof password === 'string' &&
            password.length > 0 &&
            password.length <= 1024,

        async hash() {
            throw new Error('Local hashing must not be called');
        },

        async verify() {
            throw new Error('Local verification must not be called');
        }
    };

    const provider = {
        async register() {
            return {
                ...identity,
                emailVerified: false
            };
        },

        async signIn() {
            return { ...identity };
        },

        async sendVerificationEmail() {},

        ...overrides
    };

    const service = new AuthService(
        repository,
        passwordHasher,
        provider
    );

    return { service, repository };
}

test('Firebase registration requests email verification', async t => {
    let verificationRequested = false;

    const { service, repository } = setup(t, {
        async sendVerificationEmail(token) {
            assert.equal(token, identity.idToken);
            verificationRequested = true;
        }
    });

    const result = await service.register(registration);

    assert.equal(result.verificationRequired, true);
    assert.equal(result.verificationSent, true);
    assert.equal(verificationRequested, true);

    assert.equal(result.idToken, undefined);

    assert.equal(
        await repository.findByFirebaseUid(identity.uid),
        null
    );
});

test('Firebase registration handles verification delivery failure', async t => {
    const { service } = setup(t, {
        async sendVerificationEmail() {
            throw new HttpError(429, 'Email rate limit');
        }
    });

    const result = await service.register(registration);

    assert.equal(result.verificationRequired, true);
    assert.equal(result.verificationSent, false);
});

test('Unverified Firebase user cannot authenticate', async t => {
    const { service, repository } = setup(t, {
        async signIn() {
            return {
                ...identity,
                emailVerified: false
            };
        }
    });

    await assert.rejects(
        () => service.verifyCredentials(registration),
        error => error.status === 403
    );

    assert.equal(
        await repository.findByFirebaseUid(identity.uid),
        null
    );
});

test('Verified Firebase user receives a stable Folio identity', async t => {
    const { service, repository } = setup(t);

    const first = await service.verifyCredentials(registration);
    const second = await service.verifyCredentials(registration);

    assert.equal(first.id, second.id);
    assert.equal(first.email, registration.email);
    assert.equal(first.idToken, undefined);
    assert.equal(first.password_hash, undefined);

    const stored = await repository.findByFirebaseUid(
        identity.uid
    );

    assert.equal(stored.id, first.id);
});

test('Firebase authentication cannot take over a local account', async t => {
    const { service, repository } = setup(t);

    const localUser = {
        id: crypto.randomUUID(),
        email: registration.email,
        display_name: 'Existing Local User',
        password_hash: 'existing-test-hash',
        created_at: Date.now()
    };

    await repository.create(localUser);

    await assert.rejects(
        () => service.verifyCredentials(registration),
        error => error.status === 409
    );

    const stored = await repository.findByEmail(
        registration.email
    );

    assert.equal(stored.id, localUser.id);
    assert.equal(stored.password_hash, localUser.password_hash);
});

test('Firebase identity rejects an unexpected email change', async t => {
    const { service, repository } = setup(t);

    await repository.createFirebaseUser({
        id: crypto.randomUUID(),
        email: 'previous@example.com',
        display_name: 'Existing Firebase User',
        external_id: identity.uid,
        created_at: Date.now()
    });

    await assert.rejects(
        () => service.verifyCredentials(registration),
        error => error.status === 409
    );
});