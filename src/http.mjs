import { HttpError } from './domain.mjs';

export function json(data, status = 200, headers = {}) {
    return Response.json(data, {
        status,
        headers: {
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
            ...headers
        }
    });
}

export async function body(request, maxLength = 1600000) {
    const raw = await request.text();

    if (raw.length > maxLength) {
        throw new HttpError(413, 'Request is too large.');
    }

    try {
        const value = JSON.parse(raw);

        if (
            !value ||
            typeof value !== 'object' ||
            Array.isArray(value)
        ) {
            throw new Error();
        }

        return value;
    } catch {
        throw new HttpError(400, 'Invalid JSON request.');
    }
}

export function requireSameOrigin(request) {
    const expectedOrigin = new URL(request.url).origin;
    const actualOrigin = request.headers.get('Origin');

    if (actualOrigin !== expectedOrigin) {
        throw new HttpError(403, 'Invalid request origin.');
    }
}