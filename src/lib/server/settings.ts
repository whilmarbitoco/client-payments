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

/**
 * The whole rule for who may become an account here, in one predicate.
 *
 * Both halves matter. The switch is the operator's; the verification is
 * Google's — this app has no mailer, so it can never prove an address itself,
 * and an unverified address is one somebody else may actually own.
 *
 * Kept pure and separate from the Better Auth hook that calls it so it can be
 * tested directly: `$lib/server/auth` cannot be imported outside SvelteKit.
 */
export function mayCreateAccount(
	settings: Pick<AppSettings, 'signupsEnabled'>,
	candidate: { emailVerified?: boolean | null }
): boolean {
	if (!settings.signupsEnabled) return false;
	return candidate.emailVerified === true;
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
