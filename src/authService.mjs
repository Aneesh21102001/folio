import { HttpError } from './domain.mjs';

export class AuthService {
    constructor(
        userRepository,
        passwordHasher,
        firebaseProvider = null
    ) {
        this.userRepository = userRepository;
        this.passwordHasher = passwordHasher;
        this.firebaseProvider = firebaseProvider;
    }

    normalizeEmail(email) {
        return typeof email === 'string'
            ? email.trim().toLowerCase()
            : '';
    }

    validateRegistration(displayName, email, password) {
        if (
            typeof displayName !== 'string' ||
            !displayName.trim() ||
            displayName.trim().length > 80
        ) {
            throw new HttpError(400, 'Invalid display name');
        }

        if (
            email.length > 254 ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
        ) {
            throw new HttpError(400, 'Invalid email address');
        }

        if (
            !this.passwordHasher.isValidInput(password) ||
            [...password].length < 8
        ) {
            throw new HttpError(
                400,
                'Password must contain at least 8 characters'
            );
        }
    }

    toPublicUser(user) {
        return {
            id: user.id,
            email: user.email,
            display_name: user.display_name,
            created_at: user.created_at
        };
    }

    async register(input) {
        const { displayName, password } = input;

        const email = this.normalizeEmail(input.email);

        this.validateRegistration(
            displayName,
            email,
            password
        );

        if (this.firebaseProvider) {
            return this.registerWithFirebase({
                email,
                password,
                displayName: displayName.trim()
            });
        }

        const passwordHash = await this.passwordHasher.hash(
            password
        );

        const user = {
            id: crypto.randomUUID(),
            email,
            display_name: displayName.trim(),
            password_hash: passwordHash,
            created_at: Date.now()
        };

        const created = await this.userRepository.create(user);

        if (!created) {
            throw new HttpError(409, 'Email is already registered');
        }

        return this.toPublicUser(user);
    }

    async verifyCredentials(input) {
        const email = this.normalizeEmail(input.email);
        const password = input.password;

        if (
            !email ||
            !this.passwordHasher.isValidInput(password)
        ) {
            throw new HttpError(401, 'Invalid email or password');
        }

        if (this.firebaseProvider) {
            return this.verifyWithFirebase({
                email,
                password
            });
        }

        const user = await this.userRepository.findByEmail(email);

        if (!user) {
            // Perform comparable hashing work even when
            // the account does not exist.
            await this.passwordHasher.hash(password);

            throw new HttpError(401, 'Invalid email or password');
        }

        const validPassword = await this.passwordHasher.verify(
            password,
            user.password_hash
        );

        if (!validPassword) {
            throw new HttpError(401, 'Invalid email or password');
        }

        return this.toPublicUser(user);
    }

    async sendVerificationSafely(idToken) {
        try {
            await this.firebaseProvider.sendVerificationEmail(idToken);
            return true;
        } catch (error) {
            if (error instanceof HttpError) {
                return false;
            }

            throw error;
        }
    }

    async registerWithFirebase(input) {
        if (await this.userRepository.emailExists(input.email)) {
            throw new HttpError(
                409,
                'Email is already registered'
            );
        }

        const identity = await this.firebaseProvider.register(input);

        const verificationSent =
            await this.sendVerificationSafely(identity.idToken);

        return {
            email: identity.email,
            display_name: input.displayName,
            verificationRequired: true,
            verificationSent
        };
    }

    async verifyWithFirebase(input) {
        const identity = await this.firebaseProvider.signIn(input);

        if (!identity.emailVerified) {
            const sent = await this.sendVerificationSafely(
                identity.idToken
            );

            throw new HttpError(
                403,
                sent
                    ? 'Verify your email before signing in. A verification email has been sent.'
                    : 'Verify your email before signing in. If needed, try again later to request another email.'
            );
        }

        const email = this.normalizeEmail(identity.email);

        let user = await this.userRepository.findByFirebaseUid(
            identity.uid
        );

        if (!user) {
            const displayName =
                typeof identity.displayName === 'string'
                    ? identity.displayName.trim()
                    : '';

            const newUser = {
                id: crypto.randomUUID(),
                email,
                display_name:
                    displayName.slice(0, 80) ||
                    email.split('@')[0].slice(0, 80),
                external_id: identity.uid,
                created_at: Date.now()
            };

            await this.userRepository.createFirebaseUser(newUser);

            user = await this.userRepository.findByFirebaseUid(
                identity.uid
            );

            if (!user) {
                throw new HttpError(
                    409,
                    'This email is associated with another account'
                );
            }
        }

        if (this.normalizeEmail(user.email) !== email) {
            throw new HttpError(
                409,
                'Account email has changed. Contact support.'
            );
        }

        return this.toPublicUser(user);
    }
}