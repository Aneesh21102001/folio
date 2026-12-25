import { HttpError } from './domain.mjs';

export class AuthService {
    constructor(userRepository, passwordHasher) {
        this.userRepository = userRepository;
        this.passwordHasher = passwordHasher;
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
            [...password].length < 15
        ) {
            throw new HttpError(
                400,
                'Password must contain at least 15 characters'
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
}