import test from 'node:test';
import assert from 'node:assert/strict';

import {
    withSecurityHeaders
} from '../src/securityHeaders.mjs';

test('HTTP responses include security headers', () => {
    const response = withSecurityHeaders(
        new Response('Hello Folio'),
        'http://localhost:3000'
    );

    assert.equal(
        response.headers.get('X-Frame-Options'),
        'DENY'
    );

    assert.equal(
        response.headers.get('X-Content-Type-Options'),
        'nosniff'
    );

    assert.equal(
        response.headers.get('Cache-Control'),
        'no-store'
    );

    assert.ok(
        response.headers
            .get('Content-Security-Policy')
            .includes("script-src 'self'")
    );

    assert.equal(
        response.headers.get('Strict-Transport-Security'),
        null
    );
});

test('HTTPS responses include transport security', () => {
    const response = withSecurityHeaders(
        new Response('Secure Folio'),
        'https://folio.example.com'
    );

    assert.equal(
        response.headers.get('Strict-Transport-Security'),
        'max-age=31536000'
    );
});

test('security headers preserve response status, cookies and body', async () => {
    const original = Response.json(
        { success: true },
        {
            status: 201,
            headers: {
                'Set-Cookie':
                    'folio_session=test; HttpOnly; Path=/'
            }
        }
    );

    const response = withSecurityHeaders(
        original,
        'http://localhost:3000'
    );

    assert.equal(response.status, 201);

    assert.match(
        response.headers.get('Set-Cookie'),
        /folio_session=test/
    );

    assert.deepEqual(
        await response.json(),
        { success: true }
    );
});