import test from 'node:test';
import assert from 'node:assert/strict';
import { PasswordHasher } from '../src/passwordHasher.mjs';

test('password hasher verifies correct and incorrect passwords', async () => {
    const hasher = new PasswordHasher();

    const password = 'Folio-Test-Password-123';

    const hash = await hasher.hash(password);

    assert.notEqual(hash, password);

    assert.equal(
        await hasher.verify(password, hash),
        true
    );

    assert.equal(
        await hasher.verify('IncorrectPassword', hash),
        false
    );
});

test('identical passwords produce different hashes', async () => {
    const hasher = new PasswordHasher();

    const password = 'Folio-Test-Password-123';

    const firstHash = await hasher.hash(password);
    const secondHash = await hasher.hash(password);

    assert.notEqual(firstHash, secondHash);

    assert.equal(
        await hasher.verify(password, firstHash),
        true
    );
});

test('malformed password hashes are rejected', async () => {
    const hasher = new PasswordHasher();

    assert.equal(
        await hasher.verify('password', 'invalid-hash'),
        false
    );

    assert.equal(
        await hasher.verify('password', null),
        false
    );
});