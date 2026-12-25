function cookieName(request) {
    return new URL(request.url).protocol === 'https:'
        ? '__Host-folio_session'
        : 'folio_session';
}

export function readSessionToken(request) {
    const cookies = request.headers.get('Cookie') || '';
    const name = cookieName(request);

    for (const cookie of cookies.split(';')) {
        const value = cookie.trim();

        if (value.startsWith(`${name}=`)) {
            return value.slice(name.length + 1);
        }
    }

    return null;
}

export function sessionCookie(request, token, maxAge) {
    const secure = new URL(request.url).protocol === 'https:'
        ? '; Secure'
        : '';

    return `${cookieName(request)}=${token}` +
        `; Path=/; HttpOnly; SameSite=Strict` +
        `; Max-Age=${maxAge}${secure}`;
}