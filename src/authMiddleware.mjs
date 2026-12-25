import { HttpError } from './domain.mjs';
import { readSessionToken } from './sessionCookie.mjs';

export async function requireAuthenticatedUser(
    request,
    sessionService
) {
    const token = readSessionToken(request);

    const user = await sessionService.resolve(token);

    if (!user) {
        throw new HttpError(
            401,
            'Authentication required.'
        );
    }

    return user;
}