import { eq } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { session, user } from '$lib/server/db/schema';

/**
 * Suspension checks, kept apart from `$lib/server/admin` so that the request
 * chokepoint in `hooks.server.ts` — which runs on every single request — does
 * not pull the console's whole query surface in with it.
 */

/** True when the account exists and carries a suspension. */
export async function isUserSuspended(userId: string): Promise<boolean> {
	const rows = await db
		.select({ suspendedAt: user.suspendedAt })
		.from(user)
		.where(eq(user.id, userId))
		.limit(1);
	return Boolean(rows[0]?.suspendedAt);
}

/**
 * Returns true when the account is suspended, clearing any sessions it still
 * holds on the way out so the block survives a restart of the app and does not
 * depend on the console having caught every session at suspension time.
 */
export async function revokeSuspendedSessions(userId: string): Promise<boolean> {
	if (!(await isUserSuspended(userId))) return false;
	await db.delete(session).where(eq(session.userId, userId));
	return true;
}
