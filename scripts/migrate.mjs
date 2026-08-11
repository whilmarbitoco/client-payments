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

/** Turns the common connection failures into something actionable. */
function explain(error) {
	const code = error?.cause?.code ?? error?.code;

	if (code === '28P01' || code === '28000') {
		return [
			'The database rejected the password.',
			'',
			'Postgres only applies POSTGRES_PASSWORD when it initialises an empty data',
			'directory. If this stack has been deployed before, the volume still holds the',
			'password from that first boot and changing the variable has no effect.',
			'',
			'Either remove the postgres volume and redeploy (this erases the database), or',
			'set the stored password to match:',
			'',
			"  ALTER USER <user> WITH PASSWORD '<the value of POSTGRES_PASSWORD>';"
		].join('\n');
	}

	if (code === 'ECONNREFUSED' || code === 'ENOTFOUND' || code === 'EAI_AGAIN') {
		return [
			'Could not reach the database host named in DATABASE_URL.',
			'Check the host name resolves on this network and that the database has started.'
		].join('\n');
	}

	if (code === '3D000') {
		return 'DATABASE_URL names a database that does not exist.';
	}

	return null;
}

const sql = postgres(url, { max: 1 });

try {
	await migrate(drizzle(sql), { migrationsFolder: './drizzle' });
	console.log('migrations applied');
} catch (error) {
	const hint = explain(error);
	if (hint) {
		console.error(`\nmigration failed: ${hint}\n`);
	} else {
		console.error('migration failed:', error);
	}
	process.exitCode = 1;
} finally {
	await sql.end();
}
