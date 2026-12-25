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

const assets = ${JSON.stringify(assets)};

export default {
    async fetch(request, env) {
        const path = new URL(request.url).pathname;

        if (path.startsWith('/api/')) {
            return api(request, env.DB);
        }

        const asset = assets[path];

        if (!asset) {
            return new Response('Not found', {
                status: 404
            });
        }

        return new Response(asset.body, {
            headers: {
                'Content-Type': asset.type + '; charset=utf-8',
                'X-Content-Type-Options': 'nosniff'
            }
        });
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