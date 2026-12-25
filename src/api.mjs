import { users, HttpError } from './domain.mjs';
import { DocumentRepository } from './repository.mjs';
import { DocumentService } from './service.mjs';

import { UserRepository } from './userRepository.mjs';
import { PasswordHasher } from './passwordHasher.mjs';
import { AuthService } from './authService.mjs';
import { SessionRepository } from './sessionRepository.mjs';
import { SessionService } from './sessionService.mjs';
import { AuthController } from './authController.mjs';

import { json, body } from './http.mjs';

export async function api(request, db, { enableAuth = false } = {}) {
  try {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;

    if (path.startsWith('/api/auth/')) {
        if (!enableAuth) {
            throw new HttpError(404, 'Endpoint not found.');
        }

        const userRepository = new UserRepository(db);
        const passwordHasher = new PasswordHasher();

        const authService = new AuthService(
            userRepository,
            passwordHasher
        );

        const sessionRepository = new SessionRepository(db);

        const sessionService = new SessionService(
            sessionRepository,
            userRepository
        );

        const controller = new AuthController(
            authService,
            sessionService
        );

        return await controller.handle(request);
    }

    // Health check
    if (path === '/api/health' && method === 'GET') {
      return json({ status: 'ok' });
    }

    // List demo users
    if (path === '/api/users' && method === 'GET') {
      return json(users);
    }

    // Validate demo user
    const user = request.headers.get('x-demo-user');

    if (!users.some((u) => u.id === user)) {
      throw new HttpError(401, 'Choose a demo user.');
    }

    const repository = new DocumentRepository(db);
    const service = new DocumentService(repository);

    // Documents
    if (path === '/api/documents') {
      if (method === 'GET') {
        return json(await service.list(user));
      }

      if (method === 'POST') {
        const data = await body(request);

        return json(
          await service.create(user, data),
          201
        );
      }
    }

    // Document-specific routes
    const match = path.match(
      /^\/api\/documents\/([a-f0-9-]+)(?:\/(shares))?$/
    );

    if (match) {
      const id = match[1];
      const resource = match[2];

      // Share / unshare document
      if (
        resource === 'shares' &&
        (method === 'POST' || method === 'DELETE')
      ) {
        const data = await body(request);

        return json(
          await service.share(
            id,
            user,
            data.userId,
            method === 'POST',
            data.role
          )
        );
      }

      // Get document
      if (!resource && method === 'GET') {
        return json(await service.get(id, user));
      }

      // Update document
      if (!resource && method === 'PUT') {
        const data = await body(request);

        return json(
          await service.save(id, user, data)
        );
      }
    }

    throw new HttpError(404, 'Endpoint not found.');
  } catch (error) {
    if (error instanceof HttpError) {
      return json(
        { error: error.message },
        error.status
      );
    }

    console.error(
      JSON.stringify({
        level: 'error',
        event: 'api_failure',
        message: error.message,
      })
    );

    return json(
      { error: 'Something went wrong. Please try again.' },
      500
    );
  }
}