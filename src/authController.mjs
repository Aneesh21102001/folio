import { HttpError } from './domain.mjs';
import {
    json,
    body,
    requireSameOrigin
} from './http.mjs';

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

function sessionCookie(request, token, maxAge) {
    const secure = new URL(request.url).protocol === 'https:'
        ? '; Secure'
        : '';

    return `${cookieName(request)}=${token}` +
        `; Path=/; HttpOnly; SameSite=Strict` +
        `; Max-Age=${maxAge}${secure}`;
}

export class AuthController {
    constructor(authService, sessionService) {
        this.authService = authService;
        this.sessionService = sessionService;
    }

    async register(request) {
        const input = await body(request, 8192);

        const user = await this.authService.register(input);

        return json({ user }, 201);
    }

    async login(request) {
        const input = await body(request, 8192);

        const user =
            await this.authService.verifyCredentials(input);

        const previousToken = readSessionToken(request);

        if (previousToken) {
            await this.sessionService.revoke(previousToken);
        }

        const session =
            await this.sessionService.create(user.id);

        const maxAge = Math.max(
            0,
            Math.floor(
                (session.expiresAt - Date.now()) / 1000
            )
        );

        return json({ user }, 200, {
            'Set-Cookie': sessionCookie(
                request,
                session.token,
                maxAge
            )
        });
    }

    async logout(request) {
        const token = readSessionToken(request);

        await this.sessionService.revoke(token);

        return json({ success: true }, 200, {
            'Set-Cookie': sessionCookie(request, '', 0)
        });
    }

    async me(request) {
        const token = readSessionToken(request);

        const user = await this.sessionService.resolve(token);

        if (!user) {
            throw new HttpError(401, 'Authentication required.');
        }

        return json({ user });
    }

    async handle(request) {
        const path = new URL(request.url).pathname;
        const method = request.method;

        if (method === 'POST') {
            requireSameOrigin(request);
        }

        if (path === '/api/auth/register' && method === 'POST') {
            return this.register(request);
        }

        if (path === '/api/auth/login' && method === 'POST') {
            return this.login(request);
        }

        if (path === '/api/auth/logout' && method === 'POST') {
            return this.logout(request);
        }

        if (path === '/api/auth/me' && method === 'GET') {
            return this.me(request);
        }

        throw new HttpError(404, 'Endpoint not found.');
    }
}