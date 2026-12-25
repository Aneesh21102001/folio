export function withSecurityHeaders(response, requestUrl) {
    const headers = new Headers(response.headers);

    headers.set(
        'Content-Security-Policy',
        [
            "default-src 'self'",
            "script-src 'self'",
            "style-src 'self' 'unsafe-inline'",
            "img-src 'self'",
            "font-src 'self'",
            "connect-src 'self'",
            "object-src 'none'",
            "base-uri 'none'",
            "frame-ancestors 'none'",
            "form-action 'self'"
        ].join('; ')
    );

    headers.set('X-Frame-Options', 'DENY');

    headers.set(
        'X-Content-Type-Options',
        'nosniff'
    );

    headers.set(
        'Referrer-Policy',
        'strict-origin-when-cross-origin'
    );

    headers.set(
        'Permissions-Policy',
        'camera=(), microphone=(), geolocation=()'
    );

    headers.set(
        'Cache-Control',
        'no-store'
    );

    if (new URL(requestUrl).protocol === 'https:') {
        headers.set(
            'Strict-Transport-Security',
            'max-age=31536000'
        );
    }

    return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers
    });
}