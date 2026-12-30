import {
    createHash,
    createHmac,
    randomBytes,
    timingSafeEqual
} from 'node:crypto';

import { Buffer } from 'node:buffer';

const COOKIE_TTL = 12 * 60 * 60;

function validSecret(secret) {
    return typeof secret === 'string' &&
        /^[a-f0-9]{64}$/i.test(secret);
}

function allowedTransport(request) {
    const url = new URL(request.url);

    return url.protocol === 'https:' ||
        (
            url.protocol === 'http:' &&
            ['localhost', '127.0.0.1', '[::1]']
                .includes(url.hostname)
        );
}

function digest(value) {
    return createHash('sha256')
        .update(value)
        .digest();
}

function cookieName(request) {
    return new URL(request.url).protocol === 'https:'
        ? '__Host-folio_dev'
        : 'folio_dev';
}

function signature(request, secret, expires, nonce) {
    const origin = new URL(request.url).origin;

    return createHmac('sha256', secret)
        .update(`folio-dev:v1:${origin}:${expires}:${nonce}`)
        .digest();
}

export function createDevAccessCookie(
    request,
    secret,
    now = Date.now()
) {
    if (!validSecret(secret) || !allowedTransport(request)) {
        throw new Error('Invalid development access configuration');
    }

    const expires = Math.floor(now / 1000) + COOKIE_TTL;

    const nonce = randomBytes(16).toString('hex');

    const signed = signature(
        request,
        secret,
        expires,
        nonce
    ).toString('hex');

    const token = `${expires}.${nonce}.${signed}`;

    const attributes = [
        `${cookieName(request)}=${token}`,
        'Path=/',
        'HttpOnly',
        'SameSite=Strict',
        `Max-Age=${COOKIE_TTL}`
    ];

    if (new URL(request.url).protocol === 'https:') {
        attributes.push('Secure');
    }

    return attributes.join('; ');
}

export function hasValidDevCookie(
    request,
    secret,
    now = Date.now()
) {
    if (!validSecret(secret) || !allowedTransport(request)) {
        return false;
    }

    const name = cookieName(request);

    const cookies = (
        request.headers.get('Cookie') || ''
    )
        .split(';')
        .map(value => value.trim())
        .filter(value => value.startsWith(`${name}=`));

    if (cookies.length !== 1) {
        return false;
    }

    const token = cookies[0].slice(name.length + 1);

    const match = token.match(
        /^(\d{10})\.([a-f0-9]{32})\.([a-f0-9]{64})$/
    );

    if (!match) {
        return false;
    }

    const [, expires, nonce, signed] = match;

    if (Number(expires) <= Math.floor(now / 1000)) {
        return false;
    }

    const expected = signature(
        request,
        secret,
        expires,
        nonce
    );

    return timingSafeEqual(
        Buffer.from(signed, 'hex'),
        expected
    );
}

export function checkDevAccess(
    request,
    secret,
    now = Date.now()
) {
    if (!validSecret(secret)) {
        return new Response(
            'Development access is not configured.',
            { status: 503 }
        );
    }

    if (!allowedTransport(request)) {
        return new Response(
            'HTTPS required.',
            { status: 403 }
        );
    }

    if (hasValidDevCookie(request, secret, now)) {
        return null;
    }

    const authorization =
        request.headers.get('Authorization') || '';

    const expected = 'Basic ' + Buffer.from(
        `folio-dev:${secret}`,
        'utf8'
    ).toString('base64');

    const authorized =
        authorization.length <= 256 &&
        timingSafeEqual(
            digest(authorization),
            digest(expected)
        );

    if (!authorized) {
        return new Response(
            'Development authentication required.',
            {
                status: 401,
                headers: {
                    'WWW-Authenticate':
                        'Basic realm="Folio Development", charset="UTF-8"',

                    'Cache-Control': 'no-store'
                }
            }
        );
    }

    return null;
}