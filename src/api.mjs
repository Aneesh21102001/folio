import { users, HttpError } from './domain.mjs';
import { DocumentRepository } from './repository.mjs';
import { DocumentService } from './service.mjs';
import { UserRepository } from './userRepository.mjs';
import { PasswordHasher } from './passwordHasher.mjs';
import { AuthService } from './authService.mjs';
import { SessionRepository } from './sessionRepository.mjs';
import { SessionService } from './sessionService.mjs';
import { AuthController } from './authController.mjs';
import { requireAuthenticatedUser } from './authMiddleware.mjs';
import { json, body, requireSameOrigin } from './http.mjs';
import { RateLimitRepository } from './rateLimitRepository.mjs';
import { RateLimitService } from './rateLimitService.mjs';
import { AuthRateLimiter } from './authRateLimiter.mjs';

export async function api(
    request,
    db,
    {
        enableAuth = false,
        clientIp = 'unknown',
        firebaseProvider = null
    } = {}
) {
    try {
        const path = new URL(request.url).pathname;
        const method = request.method;

        if (path === '/api/health' && method === 'GET') {
            return json({ status: 'ok' });
        }

        let user;
        let userRepository = null;

        if (enableAuth) {
            userRepository = new UserRepository(db);

            const sessionRepository =
                new SessionRepository(db);

            const sessionService = new SessionService(
                sessionRepository,
                userRepository
            );

            if (path.startsWith('/api/auth/')) {
                const authService = new AuthService(
                    userRepository,
                    new PasswordHasher(),
                    firebaseProvider
                );

                const rateLimitRepository =
                    new RateLimitRepository(db);

                const rateLimitService =
                    new RateLimitService(rateLimitRepository);

                const authRateLimiter =
                    new AuthRateLimiter(rateLimitService);

                const controller = new AuthController(
                    authService,
                    sessionService,
                    authRateLimiter,
                    clientIp
                );

                return await controller.handle(request);
            }

            const authenticatedUser =
                await requireAuthenticatedUser(
                    request,
                    sessionService
                );

            user = authenticatedUser.id;

            if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
                requireSameOrigin(request);
            }

            if (path === '/api/users') {
                throw new HttpError(
                    404,
                    'Endpoint not found.'
                );
            }

        } else {
            // Legacy assessment demo mode.

            if (path.startsWith('/api/auth/')) {
                throw new HttpError(
                    404,
                    'Endpoint not found.'
                );
            }

            if (path === '/api/users' && method === 'GET') {
                return json(users);
            }

            user = request.headers.get('x-demo-user');

            if (!users.some((u) => u.id === user)) {
                throw new HttpError(
                    401,
                    'Choose a demo user.'
                );
            }
        }

        const service = new DocumentService(
            new DocumentRepository(db),
            userRepository
        );

        if (path === '/api/documents') {
            if (method === 'GET') {
                return json(await service.list(user));
            }

            if (method === 'POST') {
                return json(
                    await service.create(
                        user,
                        await body(request)
                    ),
                    201
                );
            }
        }

        const match = path.match(
            /^\/api\/documents\/([a-f0-9-]+)(?:\/(shares))?$/
        );

        if (match) {
            const id = match[1];

            if (
                match[2] === 'shares' &&
                (method === 'POST' || method === 'DELETE')
            ) {
                const data = await body(request);

                const target =
                    enableAuth && method === 'POST'
                        ? data.email
                        : data.userId;

                return json(
                    await service.share(
                        id,
                        user,
                        target,
                        method === 'POST',
                        data.role
                    )
                );
            }

            if (!match[2] && method === 'GET') {
                return json(
                    await service.get(id, user)
                );
            }

            if (!match[2] && method === 'PUT') {
                return json(
                    await service.save(
                        id,
                        user,
                        await body(request)
                    )
                );
            }
        }

        throw new HttpError(
            404,
            'Endpoint not found.'
        );

    } catch (error) {
        if (error instanceof HttpError) {
            const headers = {};

            if (
                error.status === 429 &&
                Number.isInteger(error.retryAfter)
            ) {
                headers['Retry-After'] =
                    String(error.retryAfter);
            }

            return json(
                { error: error.message },
                error.status,
                headers
            );
        }

        console.error(JSON.stringify({
            level: 'error',
            event: 'api_failure',
            message: error.message
        }));

        return json({
            error: 'Something went wrong. Please try again.'
        }, 500);
    }
}