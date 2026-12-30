import test from 'node:test';
import assert from 'node:assert/strict';

import {
    checkDevAccess,
    createDevAccessCookie
} from '../src/devAccess.mjs';

const secret = 'a'.repeat(64);
const rotatedSecret = 'b'.repeat(64);

const origin = 'https://folio.test';
const now = 1800000000000;

function createCookie() {
    return createDevAccessCookie(
        new Request(origin),
        secret,
        now
    );
}

function authenticatedRequest(cookie, url = origin) {
    return new Request(url, {
        headers: {
            Cookie: cookie.split(';')[0]
        }
    });
}

test('Development cookie grants access without Basic credentials', () => {
    const request = authenticatedRequest(
        createCookie(),
        `${origin}/api/documents`
    );

    assert.equal(
        checkDevAccess(request, secret, now),
        null
    );
});

test('Development cookie has secure attributes', () => {
    const cookie = createCookie();

    assert.ok(cookie.startsWith('__Host-folio_dev='));
    assert.ok(cookie.includes('HttpOnly'));
    assert.ok(cookie.includes('Secure'));
    assert.ok(cookie.includes('SameSite=Strict'));
    assert.ok(cookie.includes('Path=/'));
    assert.ok(cookie.includes('Max-Age=43200'));
    assert.ok(!cookie.includes(secret));
});

test('Tampered development cookie is rejected', () => {
    const cookie = createCookie().split(';')[0];

    const last = cookie.at(-1);

    const tampered =
        cookie.slice(0, -1) +
        (last === 'a' ? 'b' : 'a');

    const request = authenticatedRequest(tampered);

    assert.equal(
        checkDevAccess(request, secret, now).status,
        401
    );
});

test('Expired development cookie is rejected', () => {
    const request = authenticatedRequest(createCookie());

    const expiredTime = now + 13 * 60 * 60 * 1000;

    assert.equal(
        checkDevAccess(request, secret, expiredTime).status,
        401
    );
});

test('Rotating the secret invalidates existing cookies', () => {
    const request = authenticatedRequest(createCookie());

    assert.equal(
        checkDevAccess(request, rotatedSecret, now).status,
        401
    );
});

test('Development cookie cannot be reused on another origin', () => {
    const request = authenticatedRequest(
        createCookie(),
        'https://another.test'
    );

    assert.equal(
        checkDevAccess(request, secret, now).status,
        401
    );
});