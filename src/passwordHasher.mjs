import {
    randomBytes,
    pbkdf2,
    timingSafeEqual
} from 'node:crypto';

import { promisify } from 'node:util';
import { Buffer } from 'node:buffer';

const deriveKey = promisify(pbkdf2);

export class PasswordHasher {
    constructor() {
        this.iterations = 600000;
        this.keyLength = 32;
        this.saltLength = 16;
        this.digest = 'sha256';
        this.algorithm = 'pbkdf2-sha256';
    }

    isValidInput(password) {
        return (
            typeof password === 'string' &&
            password.length > 0 &&
            Buffer.byteLength(password, 'utf8') <= 1024
        );
    }

    async hash(password) {
        if (!this.isValidInput(password)) {
            throw new TypeError('Invalid password');
        }

        const salt = randomBytes(this.saltLength);

        const hash = await deriveKey(
            password,
            salt,
            this.iterations,
            this.keyLength,
            this.digest
        );

        return [
            this.algorithm,
            this.iterations,
            salt.toString('base64url'),
            hash.toString('base64url')
        ].join('$');
    }

    async verify(password, storedHash) {
        if (
            !this.isValidInput(password) ||
            typeof storedHash !== 'string'
        ) {
            return false;
        }

        const parts = storedHash.split('$');

        if (parts.length !== 4) {
            return false;
        }

        const [algorithm, iterations, salt, hash] = parts;

        if (
            algorithm !== this.algorithm ||
            iterations !== String(this.iterations) ||
            !/^[A-Za-z0-9_-]{22}$/.test(salt) ||
            !/^[A-Za-z0-9_-]{43}$/.test(hash)
        ) {
            return false;
        }

        const saltBuffer = Buffer.from(salt, 'base64url');
        const storedBuffer = Buffer.from(hash, 'base64url');

        if (
            saltBuffer.length !== this.saltLength ||
            storedBuffer.length !== this.keyLength
        ) {
            return false;
        }

        const calculatedHash = await deriveKey(
            password,
            saltBuffer,
            this.iterations,
            this.keyLength,
            this.digest
        );

        return timingSafeEqual(
            calculatedHash,
            storedBuffer
        );
    }
}