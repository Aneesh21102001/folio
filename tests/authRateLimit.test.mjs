import test from 'node:test';
import assert from 'node:assert/strict';

import { api } from '../src/api.mjs';
import { openDatabase } from '../scripts/sqlite.mjs';

import {
    RateLimitRepository
} from '../src/rateLimitRepository.mjs';

import {
    RateLimitService
} from '../src/rateLimitService.mjs';

import {
    authRatePolicies
} from '../src/authRateLimiter.mjs';

const origin = 'http://localhost:3000';

function setup(t) {
    const db = openDatabase(':memory:');

    t.after(() => db.close());

    const rateLimitService = new RateLimitService(
        new RateLimitRepository(db)
    );

    async function request(
        path,
        data,
        clientIp = '127.0.0.1',
        extraHeaders = {}
    ) {
        return api(
            new Request(origin + path, {
                method: 'POST',

                headers: {
                    'Content-Type': 'application/json',
                    'Origin': origin,
                    ...extraHeaders
                },

                body: JSON.stringify(data)
            }),
            db,
            {
                enableAuth: true,
                clientIp
            }
        );
    }

    return { request, rateLimitService };
}

test('login account limit applies across different IPs', async (t) => {
    const { request, rateLimitService } = setup(t);

    const email = 'owner@example.com';

    for (let i = 0; i < 10; i++) {
        await rateLimitService.consume(
            'login-account',
            email,
            authRatePolicies.loginAccount
        );
    }

    const blocked = await request(
        '/api/auth/login',
        {
            email: 'Owner@Example.com',
            password: 'incorrect-password'
        },
        '192.0.2.10'
    );

    assert.equal(blocked.status, 429);

    assert.ok(
        Number(blocked.headers.get('Retry-After')) > 0
    );
});

test('login IP limit cannot be bypassed using request headers', async (t) => {
    const { request, rateLimitService } = setup(t);

    const clientIp = '192.0.2.20';

    for (let i = 0; i < 50; i++) {
        await rateLimitService.consume(
            'login-ip',
            clientIp,
            authRatePolicies.loginIp
        );
    }

    const blocked = await request(
        '/api/auth/login',
        {
            email: 'owner@example.com',
            password: 'incorrect-password'
        },
        clientIp,
        {
            'X-Forwarded-For': '192.0.2.30'
        }
    );

    assert.equal(blocked.status, 429);
});

test('registration requests are rate limited', async (t) => {
    const { request } = setup(t);

    for (let i = 0; i < 5; i++) {
        const response = await request(
            '/api/auth/register',
            {
                displayName: '',
                email: 'invalid-email',
                password: 'short'
            }
        );

        assert.equal(response.status, 400);
    }

    const blocked = await request(
        '/api/auth/register',
        {
            displayName: 'Owner',
            email: 'owner@example.com',
            password: 'ExamplePassword123!'
        }
    );

    assert.equal(blocked.status, 429);

    assert.ok(
        Number(blocked.headers.get('Retry-After')) > 0
    );
});