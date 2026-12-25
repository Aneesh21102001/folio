import { readFileSync, readdirSync } from 'node:fs';

export function runMigrations(sqlite) {
    const migrationDirectory = new URL(
        '../drizzle/',
        import.meta.url
    );

    sqlite.exec('BEGIN IMMEDIATE');

    try {
        sqlite.exec(`
            CREATE TABLE IF NOT EXISTS schema_migrations (
                name TEXT PRIMARY KEY,
                applied_at INTEGER NOT NULL
            );
        `);

        const files = readdirSync(migrationDirectory)
            .filter(file => /^\d+_.*\.sql$/.test(file))
            .sort();

        const applied = new Set(
            sqlite.prepare(
                'SELECT name FROM schema_migrations'
            ).all().map(row => row.name)
        );

        const recordMigration = sqlite.prepare(`
            INSERT INTO schema_migrations (name, applied_at)
            VALUES (?, ?)
        `);

        for (const file of files) {
            if (applied.has(file)) {
                continue;
            }

            // Compatibility with existing Folio databases
            // created before migration tracking was introduced.
            if (file === '0001_share_roles.sql') {
                const columns = sqlite.prepare(
                    'PRAGMA table_info(shares)'
                ).all();

                if (columns.some(column => column.name === 'role')) {
                    recordMigration.run(file, Date.now());
                    continue;
                }
            }

            const sql = readFileSync(
                new URL(file, migrationDirectory),
                'utf8'
            );

            sqlite.exec(sql);

            recordMigration.run(file, Date.now());
        }

        sqlite.exec('COMMIT');

    } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
    }
}