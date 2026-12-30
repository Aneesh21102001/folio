import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDatabase } from '../scripts/sqlite.mjs';

test('migrations apply automatically and are not repeated', async () => {
    const directory = mkdtempSync(
        join(tmpdir(), 'folio-migrations-')
    );

    const databasePath = join(directory, 'test.sqlite');

    let db;

    try {
        db = openDatabase(databasePath);

        const firstRun = await db.prepare(`
            SELECT name, applied_at
            FROM schema_migrations
            ORDER BY name
        `).bind().all();

        assert.deepEqual(
            firstRun.results.map(row => row.name),
            [
                '0000_documents.sql',
                '0001_share_roles.sql',
                '0002_authentication.sql',
                '0003_auth_rate_limits.sql',
                '0004_external_identity.sql'
            ]
        );

        const tables = await db.prepare(`
            SELECT name
            FROM sqlite_master
            WHERE type = 'table'
        `).bind().all();

        const tableNames = tables.results.map(row => row.name);

        assert.ok(tableNames.includes('users'));
        assert.ok(tableNames.includes('sessions'));
        assert.ok(tableNames.includes('documents'));
        assert.ok(tableNames.includes('shares'));
        assert.ok(tableNames.includes('auth_rate_limits'));

        db.close();
        db = undefined;

        // Reopen the database to simulate an application restart.
        db = openDatabase(databasePath);

        const secondRun = await db.prepare(`
            SELECT name, applied_at
            FROM schema_migrations
            ORDER BY name
        `).bind().all();

        // Verify that migrations were not executed again.
        assert.deepEqual(
            secondRun.results,
            firstRun.results
        );

    } finally {
        db?.close();

        rmSync(directory, {
            recursive: true,
            force: true
        });
    }
});