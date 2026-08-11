import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';
import { env } from '$env/dynamic/private';

type Database = PostgresJsDatabase<typeof schema>;

let instance: Database | null = null;

/**
 * Opens the connection from either a full DATABASE_URL or the discrete PG*
 * variables.
 *
 * The discrete form exists because composing a URL by hand is unsafe: a
 * password containing `@`, `/`, `:` or `#` corrupts the string and the server
 * reports it as a failed password, which sends you looking in the wrong place.
 * Passing the parts separately never has to be escaped.
 */
function open() {
	if (env.DATABASE_URL) return postgres(env.DATABASE_URL);

	const host = env.PGHOST;
	const user = env.PGUSER;
	const database = env.PGDATABASE;
	if (!host || !user || !database) {
		throw new Error('Set DATABASE_URL, or PGHOST, PGUSER, PGPASSWORD and PGDATABASE');
	}

	return postgres({
		host,
		port: Number(env.PGPORT ?? 5432),
		user,
		password: env.PGPASSWORD,
		database
	});
}

function connect(): Database {
	if (!instance) instance = drizzle(open(), { schema });
	return instance;
}

/**
 * The database handle, created the first time it is actually used.
 *
 * Building the app imports every server module so SvelteKit can analyse the
 * routes, so connecting at import time would make a production build require a
 * live database — which a build container does not have. Deferring behind a
 * proxy keeps the build environment-free while giving callers the same `db`
 * object they had before.
 */
export const db = new Proxy({} as Database, {
	get(_target, property) {
		const database = connect();
		const value = database[property as keyof Database];
		// Methods must stay bound to the real instance, not the proxy.
		return typeof value === 'function' ? value.bind(database) : value;
	}
});
