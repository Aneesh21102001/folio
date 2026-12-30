import test from 'node:test';
import assert from 'node:assert/strict';

import {
    FirebaseAuthProvider
} from '../src/firebaseAuthProvider.mjs';

test('Firebase provider registers a user', async () => {
    const provider = new FirebaseAuthProvider(
        'test-api-key',
        async (url, options) => {
            assert.ok(url.includes('accounts:signUp'));

            const body = JSON.parse(options.body);

            assert.equal(body.email, 'owner@example.com');
            assert.equal(body.returnSecureToken, true);

            return Response.json({
                localId: 'firebase-user-123',
                email: 'owner@example.com',
                displayName: 'Owner',
                idToken: 'test-id-token'
            });
        }
    );

    const user = await provider.register({
        email: 'owner@example.com',
        password: 'TestPassword123',
        displayName: 'Owner'
    });

    assert.equal(user.uid, 'firebase-user-123');
    assert.equal(user.emailVerified, false);
    assert.equal(user.displayName, 'Owner');
});

test('Firebase provider verifies identity after login', async () => {
    const provider = new FirebaseAuthProvider(
        'test-api-key',
        async (url) => {
            if (url.includes('accounts:signInWithPassword')) {
                return Response.json({
                    localId: 'firebase-user-123',
                    email: 'owner@example.com',
                    idToken: 'test-id-token'
                });
            }

            assert.ok(url.includes('accounts:lookup'));

            return Response.json({
                users: [{
                    localId: 'firebase-user-123',
                    email: 'owner@example.com',
                    displayName: 'Owner',
                    emailVerified: true
                }]
            });
        }
    );

    const user = await provider.signIn({
        email: 'owner@example.com',
        password: 'TestPassword123'
    });

    assert.equal(user.uid, 'firebase-user-123');
    assert.equal(user.emailVerified, true);
});

test('Firebase provider rejects invalid credentials', async () => {
    const provider = new FirebaseAuthProvider(
        'test-api-key',
        async () => Response.json({
            error: {
                message: 'INVALID_LOGIN_CREDENTIALS'
            }
        }, {
            status: 400
        })
    );

    await assert.rejects(
        () => provider.signIn({
            email: 'owner@example.com',
            password: 'wrong-password'
        }),
        error => error.status === 401
    );
});

test('Firebase provider sends verification email', async () => {
    const provider = new FirebaseAuthProvider(
        'test-api-key',
        async (url, options) => {
            assert.ok(url.includes('accounts:sendOobCode'));

            const body = JSON.parse(options.body);

            assert.equal(body.requestType, 'VERIFY_EMAIL');
            assert.equal(body.idToken, 'test-id-token');

            return Response.json({
                email: 'owner@example.com'
            });
        }
    );

    await provider.sendVerificationEmail('test-id-token');
});

test('Firebase provider handles network failures', async () => {
    const provider = new FirebaseAuthProvider(
        'test-api-key',
        async () => {
            throw new Error('Network unavailable');
        }
    );

    await assert.rejects(
        () => provider.signIn({
            email: 'owner@example.com',
            password: 'TestPassword123'
        }),
        error => error.status === 503
    );
});