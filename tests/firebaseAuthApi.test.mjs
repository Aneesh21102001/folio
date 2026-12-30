import test from 'node:test';
import assert from 'node:assert/strict';

import { api } from '../src/api.mjs';
import { openDatabase } from '../scripts/sqlite.mjs';

test('Firebase authentication integrates with Folio sessions', async t => {
    const db = openDatabase(':memory:');

    t.after(() => db.close());

    let verified = false;

    const identity = {
        uid: 'firebase-test-user',
        email: 'owner@example.com',
        displayName: 'Owner',
        idToken: 'internal-token'
    };

    const firebaseProvider = {
        async register() {
            return {
                ...identity,
                emailVerified: false
            };
        },

        async signIn() {
            return {
                ...identity,
                emailVerified: verified
            };
        },

        async sendVerificationEmail() {}
    };

    const options = {
        enableAuth: true,
        firebaseProvider,
        clientIp: '127.0.0.1'
    };

    const credentials = {
        email: 'owner@example.com',
        password: 'TestPassword123',
        displayName: 'Owner'
    };

    function post(path, data) {
        return new Request(
            `https://folio.test${path}`,
            {
                method: 'POST',

                headers: {
                    'Content-Type': 'application/json',
                    'Origin': 'https://folio.test'
                },

                body: JSON.stringify(data)
            }
        );
    }

    const registration = await api(
        post('/api/auth/register', credentials),
        db,
        options
    );

    assert.equal(registration.status, 201);

    const registrationData = await registration.json();

    assert.equal(registrationData.verificationRequired, true);
    assert.equal(registrationData.verificationSent, true);
    assert.equal(registrationData.idToken, undefined);

    assert.equal(
        registration.headers.get('Set-Cookie'),
        null
    );

    const rejected = await api(
        post('/api/auth/login', credentials),
        db,
        options
    );

    assert.equal(rejected.status, 403);

    assert.equal(
        rejected.headers.get('Set-Cookie'),
        null
    );

    verified = true;

    const login = await api(
        post('/api/auth/login', credentials),
        db,
        options
    );

    assert.equal(login.status, 200);

    const loginData = await login.json();

    const cookie = login.headers
        .get('Set-Cookie')
        .split(';')[0];

    const profile = await api(
        new Request('https://folio.test/api/auth/me', {
            headers: {
                Cookie: cookie
            }
        }),
        db,
        options
    );

    assert.equal(profile.status, 200);

    const profileData = await profile.json();

    assert.equal(
        profileData.user.id,
        loginData.user.id
    );

    assert.equal(
        profileData.user.email,
        credentials.email
    );

    assert.equal(loginData.user.idToken, undefined);
    assert.equal(loginData.user.password_hash, undefined);
});