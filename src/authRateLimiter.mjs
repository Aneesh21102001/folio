import { HttpError } from './domain.mjs';

export const authRatePolicies = {
    loginAccount: {
        limit: 10,
        windowMs: 15 * 60 * 1000
    },

    loginIp: {
        limit: 50,
        windowMs: 15 * 60 * 1000
    },

    registrationIp: {
        limit: 5,
        windowMs: 60 * 60 * 1000
    }
};

export class AuthRateLimiter {
    constructor(rateLimitService) {
        this.rateLimitService = rateLimitService;
    }

    async enforce(scope, identifier, policy) {
        const result = await this.rateLimitService.consume(
            scope,
            identifier,
            policy
        );

        if (!result.allowed) {
            const error = new HttpError(
                429,
                'Too many attempts. Please try again later.'
            );

            error.retryAfter = result.retryAfter;

            throw error;
        }
    }

    async checkLoginAccount(email) {
        const normalized = typeof email === 'string'
            ? email.trim().toLowerCase()
            : '';

        const identifier =
            normalized && normalized.length <= 254
                ? normalized
                : '[invalid-email]';

        await this.enforce(
            'login-account',
            identifier,
            authRatePolicies.loginAccount
        );
    }

    async checkLoginIp(ip) {
        await this.enforce(
            'login-ip',
            ip,
            authRatePolicies.loginIp
        );
    }

    async checkRegistrationIp(ip) {
        await this.enforce(
            'registration-ip',
            ip,
            authRatePolicies.registrationIp
        );
    }
}