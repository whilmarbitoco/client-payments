import { sql } from 'drizzle-orm';
import { db } from '$lib/server/db';
import type { RequestHandler } from './$types';

/**
 * Container health check. Reports unhealthy when the database is unreachable,
 * so an orchestrator does not route traffic to an instance that cannot serve a
 * single page of this app.
 */
export const GET: RequestHandler = async () => {
	try {
		await db.execute(sql`select 1`);
		return new Response(JSON.stringify({ status: 'ok' }), {
			headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }
		});
	} catch {
		return new Response(JSON.stringify({ status: 'degraded', database: 'unreachable' }), {
			status: 503,
			headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }
		});
	}
};
