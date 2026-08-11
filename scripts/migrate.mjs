import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';

/**
 * Applies pending migrations at deploy time.
 *
 * Uses drizzle-orm's programmatic migrator rather than the drizzle-kit CLI so
 * it runs from a production image that carries no dev dependencies.
 */
const url = process.env.DATABASE_URL;
if (!url) {
	console.error('DATABASE_URL is not set');
	process.exit(1);
}

const sql = postgres(url, { max: 1 });

try {
	await migrate(drizzle(sql), { migrationsFolder: './drizzle' });
	console.log('migrations applied');
} catch (error) {
	console.error('migration failed:', error);
	process.exitCode = 1;
} finally {
	await sql.end();
}
