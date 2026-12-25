import { DatabaseSync } from 'node:sqlite';
import { runMigrations } from './migrations.mjs';

export function openDatabase(path) {
    const sqlite = new DatabaseSync(path);

    try {
        sqlite.exec(`
            PRAGMA foreign_keys = ON;
            PRAGMA journal_mode = WAL;
        `);

        runMigrations(sqlite);

    } catch (error) {
        sqlite.close();
        throw error;
    }

    return {
        close: () => sqlite.close(),

        prepare(sql) {
            const statement = sqlite.prepare(sql);

            return {
                bind(...args) {
                    return {
                        async all() {
                            return {
                                results: statement.all(...args)
                            };
                        },

                        async first() {
                            return statement.get(...args) ?? null;
                        },

                        async run() {
                            return {
                                meta: {
                                    changes: statement.run(...args).changes
                                }
                            };
                        }
                    };
                }
            };
        }
    };
}