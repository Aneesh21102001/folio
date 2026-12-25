import { createServer } from 'node:http';
import { mkdirSync, readFileSync } from 'node:fs';
import { api } from '../src/api.mjs';
import { openDatabase } from './sqlite.mjs';
import { SessionRepository } from '../src/sessionRepository.mjs';
import { RateLimitRepository } from '../src/rateLimitRepository.mjs';
import { MaintenanceService } from '../src/maintenanceService.mjs';
import { withSecurityHeaders } from '../src/securityHeaders.mjs';

mkdirSync('data', { recursive: true });

const db = openDatabase(
    process.env.DB_PATH || 'data/folio.sqlite'
);

const maintenance = new MaintenanceService(
    new SessionRepository(db),
    new RateLimitRepository(db)
);

let maintenanceRunning = false;

async function runMaintenance() {
    if (maintenanceRunning) return;

    maintenanceRunning = true;

    try {
        const result = await maintenance.run();

        console.log(JSON.stringify({
            level: 'info',
            event: 'maintenance_completed',
            ...result
        }));

    } catch (error) {
        console.error(JSON.stringify({
            level: 'error',
            event: 'maintenance_failed',
            message: error.message
        }));

    } finally {
        maintenanceRunning = false;
    }
}

// Run immediately when the server starts.
await runMaintenance();

// Run every hour while the local server is running.
setInterval(
    runMaintenance,
    60 * 60 * 1000
).unref();

const port = Number(process.env.PORT || 3000);
const origin = `http://localhost:${port}`;

const files = {
    '/': ['index.html', 'text/html; charset=utf-8'],
    '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
    '/styles.css': ['styles.css', 'text/css; charset=utf-8']
};

const server = createServer(async (req, res) => {
    try {
        let response;

        const path = new URL(req.url, origin).pathname;

        if (path.startsWith('/api/')) {
            const request = new Request(origin + req.url, {
                method: req.method,
                headers: req.headers,
                ...(!['GET', 'HEAD'].includes(req.method)
                    ? {
                        body: req,
                        duplex: 'half'
                    }
                    : {})
            });

            response = await api(request, db, {
                enableAuth: true,

                clientIp: req.socket.remoteAddress || 'unknown'
            });

        } else if (files[path]) {
            const [file, type] = files[path];

            response = new Response(
                readFileSync(
                    new URL('../public/' + file, import.meta.url)
                ),
                {
                    headers: {
                        'Content-Type': type
                    }
                }
            );

        } else {
            response = new Response('Not found', {
                status: 404
            });
        }

        response = withSecurityHeaders(response, origin);

        const responseHeaders =
            Object.fromEntries(response.headers);

        if (response.status === 413) {
            responseHeaders.Connection = 'close';
        }

        res.writeHead(
            response.status,
            responseHeaders
        );

        res.end(
            Buffer.from(await response.arrayBuffer())
        );

    } catch (error) {
        console.error(error.message);

        const response = withSecurityHeaders(
            new Response('Server error', {
                status: 500
            }),
            origin
        );

        res.writeHead(
            response.status,
            Object.fromEntries(response.headers)
        );

        res.end(
            Buffer.from(await response.arrayBuffer())
        );
    }
});

server.listen(port, '127.0.0.1', () => {
    console.log(`Folio running at ${origin}`);
});