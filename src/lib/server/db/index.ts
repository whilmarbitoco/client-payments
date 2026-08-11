import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';
import { env } from '$env/dynamic/private';

type Database = PostgresJsDatabase<typeof schema>;

let instance: Database | null = null;

function connect(): Database {
	if (instance) return instance;
	if (!env.DATABASE_URL) throw new Error('DATABASE_URL is not set');
	instance = drizzle(postgres(env.DATABASE_URL), { schema });
	return instance;
}

/**
 * The database handle, created the first time it is actually used.
 *
 * Building the app imports every server module so SvelteKit can analyse the
 * routes, so connecting at import time would make a production build require a
 * live DATABASE_URL — which a build container does not have. Deferring behind a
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
