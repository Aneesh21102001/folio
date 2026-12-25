import test from 'node:test';
import assert from 'node:assert/strict';

import { api } from '../src/api.mjs';
import { openDatabase } from '../scripts/sqlite.mjs';

const origin = 'http://localhost:3000';

function setup(t) {
    const db = openDatabase(':memory:');

    t.after(() => db.close());

    return async (
        path,
        method = 'GET',
        data,
        cookie,
        extraHeaders = {}
    ) => {
        const headers = {
            'Content-Type': 'application/json',
            'Origin': origin,
            ...extraHeaders
        };

        if (cookie) {
            headers.Cookie = cookie;
        }

        return api(
            new Request(origin + path, {
                method,
                headers,
                ...(data !== undefined
                    ? { body: JSON.stringify(data) }
                    : {})
            }),
            db,
            { enableAuth: true }
        );
    };
}

async function registerAndLogin(request, name, email) {
    const credentials = {
        displayName: name,
        email,
        password: 'StrongFolioTestPassword123!'
    };

    const registration = await request(
        '/api/auth/register',
        'POST',
        credentials
    );

    assert.equal(registration.status, 201);

    const login = await request(
        '/api/auth/login',
        'POST',
        credentials
    );

    assert.equal(login.status, 200);

    const cookie = login.headers
        .get('Set-Cookie')
        .split(';')[0];

    const { user } = await login.json();

    return { user, cookie };
}

test('documents require authenticated sessions', async (t) => {
    const request = setup(t);

    const response = await request('/api/documents');

    assert.equal(response.status, 401);

    const spoofed = await request(
        '/api/documents',
        'GET',
        undefined,
        undefined,
        { 'x-demo-user': 'alex' }
    );

    assert.equal(spoofed.status, 401);
});

test('registered users own and share documents by email', async (t) => {
    const request = setup(t);

    const alex = await registerAndLogin(
        request,
        'Alex',
        'alex@example.com'
    );

    const priya = await registerAndLogin(
        request,
        'Priya',
        'priya@example.com'
    );

    const created = await request(
        '/api/documents',
        'POST',
        { title: 'Authenticated document' },
        alex.cookie
    );

    assert.equal(created.status, 201);

    const document = await created.json();

    assert.equal(document.owner_id, alex.user.id);

    const path = `/api/documents/${document.id}`;

    const denied = await request(
        path,
        'GET',
        undefined,
        priya.cookie
    );

    assert.equal(denied.status, 404);

    const grant = await request(
        `${path}/shares`,
        'POST',
        { email: 'Priya@Example.com' },
        alex.cookie
    );

    assert.equal(grant.status, 200);

    const shared = await request(
        path,
        'GET',
        undefined,
        priya.cookie
    );

    assert.equal(shared.status, 200);
    assert.equal((await shared.json()).access_role, 'viewer');

    const changes = {
        title: 'Updated document',
        revision: document.revision,
        content: [
            { tag: 'p', children: ['Updated by Priya'] }
        ]
    };

    const blockedEdit = await request(
        path,
        'PUT',
        changes,
        priya.cookie,
        { 'x-demo-user': alex.user.id }
    );

    assert.equal(blockedEdit.status, 403);

    const blockedShare = await request(
        `${path}/shares`,
        'POST',
        {
            email: alex.user.email,
            role: 'editor'
        },
        priya.cookie
    );

    assert.equal(blockedShare.status, 403);

    const upgrade = await request(
        `${path}/shares`,
        'POST',
        {
            email: priya.user.email,
            role: 'editor'
        },
        alex.cookie
    );

    assert.equal(upgrade.status, 200);

    const edited = await request(
        path,
        'PUT',
        changes,
        priya.cookie
    );

    assert.equal(edited.status, 200);

    const revoke = await request(
        `${path}/shares`,
        'DELETE',
        { userId: priya.user.id },
        alex.cookie
    );

    assert.equal(revoke.status, 200);

    const afterRevoke = await request(
        path,
        'GET',
        undefined,
        priya.cookie
    );

    assert.equal(afterRevoke.status, 404);
});

test('cross-origin document writes are rejected', async (t) => {
    const request = setup(t);

    const account = await registerAndLogin(
        request,
        'Aneesh',
        'aneesh@example.com'
    );

    const response = await request(
        '/api/documents',
        'POST',
        { title: 'Blocked request' },
        account.cookie,
        { Origin: 'https://example.org' }
    );

    assert.equal(response.status, 403);
});