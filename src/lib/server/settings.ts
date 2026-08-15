import { eq } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { appSettings } from '$lib/server/db/schema';

/**
 * Instance settings, kept apart from `$lib/server/admin` because both the
 * sign-up path and Better Auth's user-create hook read them on paths that have
 * nothing to do with the console — the same split already made for
 * `$lib/server/suspension`.
 */

/** The constant primary key. There is one row, or none at all. */
const SINGLETON = 'singleton';

export interface AppSettings {
	signupsEnabled: boolean;
	updatedAt: Date | null;
	updatedByEmail: string | null;
}

const DEFAULTS: AppSettings = {
	signupsEnabled: true,
	updatedAt: null,
	updatedByEmail: null
};

/**
 * The current settings, or the defaults when nothing has been saved yet.
 *
 * A deployment that has never been touched has no row, and it must read as
 * open — otherwise a fresh instance would start with sign-ups closed and no
 * account able to reopen them.
 */
export async function getAppSettings(): Promise<AppSettings> {
	const rows = await db
		.select({
			signupsEnabled: appSettings.signupsEnabled,
			updatedAt: appSettings.updatedAt,
			updatedByEmail: appSettings.updatedByEmail
		})
		.from(appSettings)
		.where(eq(appSettings.id, SINGLETON))
		.limit(1);

	return rows[0] ?? DEFAULTS;
}

/** Opens or closes sign-ups, recording which operator did it. */
export async function setSignupsEnabled(enabled: boolean, operatorEmail: string): Promise<void> {
	// Upsert rather than update: the row does not exist until the first change.
	await db
		.insert(appSettings)
		.values({
			id: SINGLETON,
			signupsEnabled: enabled,
			updatedAt: new Date(),
			updatedByEmail: operatorEmail
		})
		.onConflictDoUpdate({
			target: appSettings.id,
			set: { signupsEnabled: enabled, updatedAt: new Date(), updatedByEmail: operatorEmail }
		});
}
