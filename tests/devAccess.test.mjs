import test from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';

import { checkDevAccess } from '../src/devAccess.mjs';

const secret = 'a'.repeat(64);
const url = 'https://folio-dev.example.com';

function authorization(password) {
    return 'Basic ' + Buffer.from(
        `folio-dev:${password}`
    ).toString('base64');
}

test('development access denies missing configuration', () => {
    const response = checkDevAccess(
        new Request(url),
        undefined
    );

    assert.equal(response.status, 503);
});

test('development access rejects unauthenticated requests', () => {
    const response = checkDevAccess(
        new Request(url),
        secret
    );

    assert.equal(response.status, 401);

    assert.ok(
        response.headers.has('WWW-Authenticate')
    );
});

test('development access rejects incorrect credentials', () => {
    const response = checkDevAccess(
        new Request(url, {
            headers: {
                Authorization: authorization('incorrect')
            }
        }),
        secret
    );

    assert.equal(response.status, 401);
});

test('development access accepts correct credentials', () => {
    const response = checkDevAccess(
        new Request(url, {
            headers: {
                Authorization: authorization(secret)
            }
        }),
        secret
    );

    assert.equal(response, null);
});

test('development access rejects insecure remote connections', () => {
    const response = checkDevAccess(
        new Request('http://folio-dev.example.com', {
            headers: {
                Authorization: authorization(secret)
            }
        }),
        secret
    );

    assert.equal(response.status, 403);
});