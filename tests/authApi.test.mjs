import test from 'node:test';
import assert from 'node:assert/strict';

import { api } from '../src/api.mjs';
import { openDatabase } from '../scripts/sqlite.mjs';

const origin = 'http://localhost:3000';

const account = {
    displayName: 'Aneesh',
    email: 'aneesh@example.com',
    password: 'StrongFolioTestPassword123!'
};

function setup(t) {
    const db = openDatabase(':memory:');

    t.after(() => db.close());

    return async (path, method = 'GET', data, cookie) => {
        const headers = {
            'Content-Type': 'application/json',
            'Origin': origin
        };

        if (cookie) {
            headers.Cookie = cookie;
        }

        const request = new Request(origin + path, {
            method,
            headers,
            ...(data !== undefined
                ? { body: JSON.stringify(data) }
                : {})
        });

        return api(request, db, {
            enableAuth: true
        });
    };
}

test('register, login, retrieve session and logout', async (t) => {
    const request = setup(t);

    const registration = await request(
        '/api/auth/register',
        'POST',
        account
    );

    assert.equal(registration.status, 201);

    const registered = await registration.json();

    assert.equal(registered.user.email, account.email);
    assert.equal(registered.user.password_hash, undefined);

    const login = await request(
        '/api/auth/login',
        'POST',
        account
    );

    assert.equal(login.status, 200);

    const setCookie = login.headers.get('Set-Cookie');

    assert.ok(setCookie);
    assert.match(setCookie, /HttpOnly/);
    assert.match(setCookie, /SameSite=Strict/);

    const cookie = setCookie.split(';')[0];

    const me = await request(
        '/api/auth/me',
        'GET',
        undefined,
        cookie
    );

    assert.equal(me.status, 200);

    const authenticated = await me.json();

    assert.equal(authenticated.user.email, account.email);

    const logout = await request(
        '/api/auth/logout',
        'POST',
        undefined,
        cookie
    );

    assert.equal(logout.status, 200);
    assert.match(
        logout.headers.get('Set-Cookie'),
        /Max-Age=0/
    );

    const afterLogout = await request(
        '/api/auth/me',
        'GET',
        undefined,
        cookie
    );

    assert.equal(afterLogout.status, 401);
});

test('invalid credentials and missing sessions are rejected', async (t) => {
    const request = setup(t);

    await request('/api/auth/register', 'POST', account);

    const login = await request(
        '/api/auth/login',
        'POST',
        {
            email: account.email,
            password: 'incorrect-password'
        }
    );

    assert.equal(login.status, 401);
    assert.equal(login.headers.get('Set-Cookie'), null);

    const me = await request('/api/auth/me');

    assert.equal(me.status, 401);
});

test('cross-origin authentication requests are rejected', async (t) => {
    const db = openDatabase(':memory:');

    t.after(() => db.close());

    const response = await api(
        new Request(origin + '/api/auth/register', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Origin': 'https://example.org'
            },
            body: JSON.stringify(account)
        }),
        db,
        { enableAuth: true }
    );

    assert.equal(response.status, 403);
});

test('authentication endpoints are disabled by default', async (t) => {
    const db = openDatabase(':memory:');

    t.after(() => db.close());

    const response = await api(
        new Request(origin + '/api/auth/me'),
        db
    );

    assert.equal(response.status, 404);
});