import { HttpError } from './domain.mjs';

export class FirebaseAuthProvider {
    constructor(
        apiKey,
        fetchImpl = (...args) => fetch(...args)
    ) {
        if (typeof apiKey !== 'string' || !apiKey.trim()) {
            throw new Error('Firebase API key is not configured');
        }

        this.apiKey = apiKey.trim();
        this.fetchImpl = fetchImpl;

        this.baseUrl =
            'https://identitytoolkit.googleapis.com/v1';
    }

    async request(endpoint, payload) {
        const url = new URL(
            `${this.baseUrl}/accounts:${endpoint}`
        );

        url.searchParams.set('key', this.apiKey);

        let response;
        let data;

        try {
            response = await this.fetchImpl(url.toString(), {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(payload),
                signal: AbortSignal.timeout(10000)
            });

            data = await response.json();
        } catch {
            throw new HttpError(
                503,
                'Authentication service is temporarily unavailable'
            );
        }

        if (!response.ok) {
            const code = String(
                data?.error?.message ?? ''
            ).split(':')[0].trim();

            this.handleError(code, response.status);
        }

        return data;
    }

    handleError(code, status) {
        switch (code) {
            case 'EMAIL_EXISTS':
                throw new HttpError(
                    409,
                    'Email is already registered'
                );

            case 'INVALID_EMAIL':
            case 'WEAK_PASSWORD':
            case 'PASSWORD_DOES_NOT_MEET_REQUIREMENTS':
                throw new HttpError(
                    400,
                    'Invalid email or password requirements'
                );

            case 'EMAIL_NOT_FOUND':
            case 'INVALID_PASSWORD':
            case 'INVALID_LOGIN_CREDENTIALS':
            case 'USER_DISABLED':
            case 'USER_NOT_FOUND':
            case 'INVALID_ID_TOKEN':
                throw new HttpError(
                    401,
                    'Invalid email or password'
                );

            case 'TOO_MANY_ATTEMPTS_TRY_LATER':
                throw new HttpError(
                    429,
                    'Too many attempts. Try again later'
                );
        }

        if (status === 429) {
            throw new HttpError(
                429,
                'Too many attempts. Try again later'
            );
        }

        throw new HttpError(
            503,
            'Authentication service is temporarily unavailable'
        );
    }

    validateIdentity(data) {
        if (
            typeof data?.localId !== 'string' ||
            !data.localId ||
            typeof data.email !== 'string' ||
            !data.email
        ) {
            throw new HttpError(
                503,
                'Invalid authentication service response'
            );
        }
    }

    async register({ email, password, displayName }) {
        const data = await this.request('signUp', {
            email,
            password,
            displayName,
            returnSecureToken: true
        });

        this.validateIdentity(data);

        if (typeof data.idToken !== 'string' || !data.idToken) {
            throw new HttpError(
                503,
                'Invalid authentication service response'
            );
        }

        return {
            uid: data.localId,
            email: data.email,
            displayName: data.displayName ?? displayName,
            emailVerified: false,
            idToken: data.idToken
        };
    }

    async signIn({ email, password }) {
        const data = await this.request(
            'signInWithPassword',
            {
                email,
                password,
                returnSecureToken: true
            }
        );

        this.validateIdentity(data);

        if (typeof data.idToken !== 'string' || !data.idToken) {
            throw new HttpError(
                503,
                'Invalid authentication service response'
            );
        }

        const account = await this.request('lookup', {
            idToken: data.idToken
        });

        const user = account?.users?.[0];

        this.validateIdentity(user);

        if (user.localId !== data.localId) {
            throw new HttpError(
                503,
                'Invalid authentication service response'
            );
        }

        if (user.disabled === true) {
            throw new HttpError(
                401,
                'Invalid email or password'
            );
        }

        return {
            uid: user.localId,
            email: user.email,
            displayName: user.displayName ?? '',
            emailVerified: user.emailVerified === true,
            idToken: data.idToken
        };
    }

    async sendVerificationEmail(idToken) {
        await this.request('sendOobCode', {
            requestType: 'VERIFY_EMAIL',
            idToken
        });
    }
}