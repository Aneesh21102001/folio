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

export async function body(request, maxBytes = 1600000) {
    const declaredLength =
        request.headers.get('Content-Length');

    if (
        declaredLength !== null &&
        Number(declaredLength) > maxBytes
    ) {
        throw new HttpError(
            413,
            'Request is too large.'
        );
    }

    if (!request.body) {
        throw new HttpError(
            400,
            'Invalid JSON request.'
        );
    }

    const reader = request.body.getReader();

    const decoder = new TextDecoder('utf-8', {
        fatal: true
    });

    let totalBytes = 0;
    let raw = '';

    try {
        while (true) {
            const { done, value } = await reader.read();

            if (done) break;

            totalBytes += value.byteLength;

            if (totalBytes > maxBytes) {
                throw new HttpError(
                    413,
                    'Request is too large.'
                );
            }

            raw += decoder.decode(value, {
                stream: true
            });
        }

        raw += decoder.decode();

    } catch (error) {
        if (error instanceof HttpError) {
            throw error;
        }

        throw new HttpError(
            400,
            'Invalid request body.'
        );

    } finally {
        reader.releaseLock();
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
        throw new HttpError(
            400,
            'Invalid JSON request.'
        );
    }
}

export function requireSameOrigin(request) {
    const expectedOrigin = new URL(request.url).origin;
    const actualOrigin = request.headers.get('Origin');

    if (actualOrigin !== expectedOrigin) {
        throw new HttpError(403, 'Invalid request origin.');
    }
}