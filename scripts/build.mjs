import {
    readFile,
    mkdir,
    writeFile,
    cp,
    rm
} from 'node:fs/promises';

await rm('dist', {
    recursive: true,
    force: true
});

await mkdir('dist/server', {
    recursive: true
});

await cp('src', 'dist/server/src', {
    recursive: true
});

const assets = {};

for (const [route, file, type] of [
    ['/', 'index.html', 'text/html'],
    ['/app.js', 'app.js', 'text/javascript'],
    ['/styles.css', 'styles.css', 'text/css']
]) {
    assets[route] = {
        body: await readFile(`public/${file}`, 'utf8'),
        type
    };
}

const code = `
import { api } from './src/api.mjs';
import {
    checkDevAccess,
    createDevAccessCookie,
    hasValidDevCookie
} from './src/devAccess.mjs';

import {
    withSecurityHeaders
} from './src/securityHeaders.mjs';

import {
    FirebaseAuthProvider
} from './src/firebaseAuthProvider.mjs';

import {
    MaintenanceService
} from './src/maintenanceService.mjs';

import {
    SessionRepository
} from './src/sessionRepository.mjs';

import {
    RateLimitRepository
} from './src/rateLimitRepository.mjs';

const assets = ${JSON.stringify(assets)};

export default {
    async fetch(request, env, ctx) {
        const denied = checkDevAccess(
            request,
            env.FOLIO_DEV_ACCESS_SECRET
        );

        if (denied) {
            return withSecurityHeaders(
                denied,
                request.url
            );
        }

        const path = new URL(request.url).pathname;

        let response;

        if (path.startsWith('/api/')) {
            if (env.FOLIO_ENV !== 'development') {
                response = new Response(
                    'Invalid environment configuration.',
                    { status: 503 }
                );

            } else if (
                typeof env.FIREBASE_API_KEY !== 'string' ||
                !env.FIREBASE_API_KEY.trim()
            ) {
                response = new Response(
                    'Authentication is not configured.',
                    { status: 503 }
                );

            } else {
                const firebaseProvider = new FirebaseAuthProvider(
                    env.FIREBASE_API_KEY
                );

                response = await api(request, env.DB, {
                    enableAuth: true,
                    firebaseProvider,

                    clientIp:
                        request.headers.get('CF-Connecting-IP') ||
                        'unknown'
                });
            }
        } else {
            const asset = assets[path];

            response = asset
                ? new Response(asset.body, {
                    headers: {
                        'Content-Type':
                            asset.type + '; charset=utf-8'
                    }
                })
                : new Response('Not found', {
                    status: 404
                });
        }

        if (
            path === '/' &&
            request.method === 'GET' &&
            response.ok &&
            !hasValidDevCookie(
                request,
                env.FOLIO_DEV_ACCESS_SECRET
            )
        ) {
            response.headers.append(
                'Set-Cookie',
                createDevAccessCookie(
                    request,
                    env.FOLIO_DEV_ACCESS_SECRET
                )
            );

            response.headers.set(
                'Cache-Control',
                'no-store'
            );
        }

        return withSecurityHeaders(
            response,
            request.url
        );
    },

    async scheduled(controller, env, ctx) {
        if (env.FOLIO_ENV !== 'development') {
            throw new Error(
                'Invalid maintenance environment configuration'
            );
        }

        const maintenanceService = new MaintenanceService(
            new SessionRepository(env.DB),
            new RateLimitRepository(env.DB)
        );

        const result = await maintenanceService.run();

        console.log(JSON.stringify({
            level: 'info',
            event: 'maintenance_completed',
            cron: controller.cron,

            expiredSessions: result.expiredSessions,
            expiredRateLimits: result.expiredRateLimits
        }));
    }
};
`;

await writeFile('dist/server/index.js', code);

await cp('drizzle', 'dist/drizzle', {
    recursive: true
});

const worker = await import(
    new URL('../dist/server/index.js', import.meta.url)
);

if (typeof worker.default.fetch !== 'function') {
    throw new Error('Missing worker');
}

console.log('Worker build verified.');