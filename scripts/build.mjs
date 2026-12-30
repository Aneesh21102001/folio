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
    withSecurityHeaders
} from './src/securityHeaders.mjs';

const assets = ${JSON.stringify(assets)};

export default {
    async fetch(request, env, ctx) {
        if (!ctx?.access) {
            return withSecurityHeaders(
                new Response('Development access required.', {
                    status: 403
                }),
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
            } else {
                response = await api(request, env.DB, {
                    enableAuth: true,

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

        return withSecurityHeaders(
            response,
            request.url
        );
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