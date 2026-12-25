import test from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../scripts/sqlite.mjs';
import { UserRepository } from '../src/userRepository.mjs';
import { PasswordHasher } from '../src/passwordHasher.mjs';
import { AuthService } from '../src/authService.mjs';

function setup(t) {
    const db = openDatabase(':memory:');

    t.after(() => db.close());

    const repository = new UserRepository(db);
    const hasher = new PasswordHasher();
    const service = new AuthService(repository, hasher);

    return { service, repository };
}

test('auth service registers users securely', async (t) => {
    const { service, repository } = setup(t);

    const password = 'Folio-Test-Password-123';

    const user = await service.register({
        displayName: 'Aneesh',
        email: 'ANEESH@example.com',
        password
    });

    assert.equal(user.email, 'aneesh@example.com');
    assert.equal(user.display_name, 'Aneesh');
    assert.equal('password_hash' in user, false);

    const storedUser = await repository.findByEmail(user.email);

    assert.notEqual(storedUser.password_hash, password);
});

test('auth service verifies valid login credentials', async (t) => {
    const { service } = setup(t);

    const password = 'Folio-Test-Password-123';

    const registered = await service.register({
        displayName: 'Aneesh',
        email: 'aneesh@example.com',
        password
    });

    const authenticated = await service.verifyCredentials({
        email: 'aneesh@example.com',
        password
    });

    assert.equal(authenticated.id, registered.id);
    assert.equal('password_hash' in authenticated, false);

    await assert.rejects(
        service.verifyCredentials({
            email: 'aneesh@example.com',
            password: 'IncorrectPassword'
        }),
        { status: 401 }
    );

    await assert.rejects(
        service.verifyCredentials({
            email: 'unknown@example.com',
            password
        }),
        { status: 401 }
    );
});

test('auth service rejects invalid and duplicate registrations', async (t) => {
    const { service } = setup(t);

    const input = {
        displayName: 'Aneesh',
        email: 'aneesh@example.com',
        password: 'Folio-Test-Password-123'
    };

    await assert.rejects(
        service.register({
            ...input,
            email: 'invalid-email'
        }),
        { status: 400 }
    );

    await assert.rejects(
        service.register({
            ...input,
            password: '123'
        }),
        { status: 400 }
    );

    await service.register(input);

    await assert.rejects(
        service.register(input),
        { status: 409 }
    );
});