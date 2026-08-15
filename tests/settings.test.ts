import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { mayCreateAccount } from '$lib/server/settings';

/**
 * The instance settings row: one row, defaults when it is missing, and the
 * sign-up switch. Runs against the development database and skips when
 * DATABASE_URL is absent, matching the other integration suites.
 */
describe('mayCreateAccount', () => {
	it('admits a verified address while sign-ups are open', () => {
		expect(mayCreateAccount({ signupsEnabled: true }, { emailVerified: true })).toBe(true);
	});

	it('refuses an unverified address even when sign-ups are open', () => {
		// Google says it will not vouch for the address, and this app has no way
		// to prove it either — so whoever is signing in may not own it.
		expect(mayCreateAccount({ signupsEnabled: true }, { emailVerified: false })).toBe(false);
		expect(mayCreateAccount({ signupsEnabled: true }, { emailVerified: null })).toBe(false);
		expect(mayCreateAccount({ signupsEnabled: true }, {})).toBe(false);
	});

	it('refuses everyone while sign-ups are closed', () => {
		expect(mayCreateAccount({ signupsEnabled: false }, { emailVerified: true })).toBe(false);
		expect(mayCreateAccount({ signupsEnabled: false }, { emailVerified: false })).toBe(false);
	});
});

const hasDatabase = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDatabase)('instance settings', async () => {
	const { db } = await import('$lib/server/db');
	const { appSettings } = await import('$lib/server/db/schema');
	const { getAppSettings, setSignupsEnabled } = await import('$lib/server/settings');

	// Every case starts from "never configured", which is also how a fresh
	// deployment starts.
	beforeEach(async () => {
		await db.delete(appSettings);
	});

	afterAll(async () => {
		await db.delete(appSettings);
	});

	it('reads as open when nothing has been saved', async () => {
		const settings = await getAppSettings();
		expect(settings.signupsEnabled).toBe(true);
		expect(settings.updatedAt).toBeNull();
		expect(settings.updatedByEmail).toBeNull();
	});

	it('closes sign-ups and records who did it', async () => {
		await setSignupsEnabled(false, 'boss@example.test');

		const settings = await getAppSettings();
		expect(settings.signupsEnabled).toBe(false);
		expect(settings.updatedByEmail).toBe('boss@example.test');
		expect(settings.updatedAt).toBeInstanceOf(Date);
	});

	it('opens them again', async () => {
		await setSignupsEnabled(false, 'boss@example.test');
		await setSignupsEnabled(true, 'someone-else@example.test');

		const settings = await getAppSettings();
		expect(settings.signupsEnabled).toBe(true);
		expect(settings.updatedByEmail).toBe('someone-else@example.test');
	});

	it('never accumulates a second row', async () => {
		// The check constraint makes the single-row rule true rather than merely
		// intended, so repeated writes must keep updating the same row.
		await setSignupsEnabled(false, 'boss@example.test');
		await setSignupsEnabled(true, 'boss@example.test');
		await setSignupsEnabled(false, 'boss@example.test');

		const rows = await db.select().from(appSettings);
		expect(rows).toHaveLength(1);
		expect(rows[0].id).toBe('singleton');
	});
});
