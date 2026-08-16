import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { eq, inArray } from 'drizzle-orm';
import { isAdminEmail } from '$lib/server/admin';

/**
 * The operator console: who is allowed in, what the aggregates report, and what
 * suspending an account actually does.
 *
 * The allowlist cases need no database. The rest run against the development
 * database and skip when DATABASE_URL is absent, matching authorization.test.ts.
 */

describe('isAdminEmail', () => {
	const original = process.env.ADMIN_EMAILS;
	afterEach(() => {
		if (original === undefined) delete process.env.ADMIN_EMAILS;
		else process.env.ADMIN_EMAILS = original;
	});

	it('admits an address on the list', () => {
		process.env.ADMIN_EMAILS = 'boss@example.com';
		expect(isAdminEmail('boss@example.com')).toBe(true);
	});

	it('ignores case and surrounding whitespace on both sides', () => {
		process.env.ADMIN_EMAILS = '  BOSS@example.com , second@example.com ';
		expect(isAdminEmail('boss@EXAMPLE.com')).toBe(true);
		expect(isAdminEmail(' second@example.com ')).toBe(true);
	});

	it('refuses everyone when the variable is unset or empty', () => {
		delete process.env.ADMIN_EMAILS;
		expect(isAdminEmail('boss@example.com')).toBe(false);
		process.env.ADMIN_EMAILS = '';
		expect(isAdminEmail('boss@example.com')).toBe(false);
		process.env.ADMIN_EMAILS = ' , ,, ';
		expect(isAdminEmail('boss@example.com')).toBe(false);
	});

	it('refuses an address that merely contains an allowed one', () => {
		process.env.ADMIN_EMAILS = 'boss@example.com';
		// The check must be equality, not a substring match — otherwise anyone
		// could register a longer address and walk straight in.
		expect(isAdminEmail('notboss@example.com')).toBe(false);
		expect(isAdminEmail('boss@example.com.attacker.test')).toBe(false);
	});

	it('refuses a missing address', () => {
		process.env.ADMIN_EMAILS = 'boss@example.com';
		expect(isAdminEmail(undefined)).toBe(false);
		expect(isAdminEmail(null)).toBe(false);
		expect(isAdminEmail('')).toBe(false);
	});
});

const hasDatabase = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDatabase)('operator console', async () => {
	const { db } = await import('$lib/server/db');
	const { clients, session, user } = await import('$lib/server/db/schema');
	const { deleteAccount, getAccount, listAccounts, reinstateUser, suspendUser } =
		await import('$lib/server/admin');
	const { projects } = await import('$lib/server/db/schema');
	const { isUserSuspended } = await import('$lib/server/suspension');
	const { createProject } = await import('$lib/server/projects');
	const { recordPayment } = await import('$lib/server/payments');

	const subjectId = `test-subject-${randomUUID()}`;
	const bystanderId = `test-bystander-${randomUUID()}`;
	const subjectEmail = `${subjectId}@example.test`;

	let subjectClientId = '';
	let bystanderClientId = '';

	beforeAll(async () => {
		// Nobody in these tests may be an operator, or the self-suspension guard
		// fires instead of the behaviour under test.
		process.env.ADMIN_EMAILS = 'nobody-here@example.test';

		await db.insert(user).values([
			{ id: subjectId, name: 'Subject', email: subjectEmail },
			{ id: bystanderId, name: 'Bystander', email: `${bystanderId}@example.test` }
		]);

		const [subjectClient] = await db
			.insert(clients)
			.values({ userId: subjectId, name: 'Subject Client' })
			.returning();
		subjectClientId = subjectClient.id;

		const [bystanderClient] = await db
			.insert(clients)
			.values({ userId: bystanderId, name: 'Bystander Client' })
			.returning();
		bystanderClientId = bystanderClient.id;

		const projectId = await createProject(subjectId, {
			project: {
				clientId: subjectClientId,
				name: 'Subject Project',
				description: null,
				startDate: '2026-07-01',
				agreedDeliveryDate: '2026-08-01',
				actualCompletionDate: null,
				status: 'ACTIVE'
			},
			items: [{ name: 'Build', description: null, quantity: 2, unitPrice: 1_000_000 }],
			adjustments: [],
			milestones: [],
			schedules: []
		});
		expect(projectId).toBeTruthy();

		await recordPayment(subjectId, projectId!, {
			paymentDate: '2026-07-26',
			amount: 750_000,
			method: 'GCASH',
			type: 'DOWN_PAYMENT',
			reference: null,
			description: null,
			payerName: null,
			notes: null,
			visiblePublicly: false,
			showPayer: false,
			showReference: false,
			showProof: false
		});

		// The bystander gets a project too, so "totals must not bleed" is a real
		// assertion rather than a comparison against zero.
		await createProject(bystanderId, {
			project: {
				clientId: bystanderClientId,
				name: 'Bystander Project',
				description: null,
				startDate: null,
				agreedDeliveryDate: null,
				actualCompletionDate: null,
				status: 'ACTIVE'
			},
			items: [{ name: 'Other work', description: null, quantity: 1, unitPrice: 9_900_000 }],
			adjustments: [],
			milestones: [],
			schedules: []
		});
	});

	afterAll(async () => {
		await db.delete(clients).where(inArray(clients.id, [subjectClientId, bystanderClientId]));
		await db.delete(user).where(inArray(user.id, [subjectId, bystanderId]));
	});

	describe('aggregates', () => {
		it('reports one account’s own counts and totals', async () => {
			const account = await getAccount(subjectId);
			expect(account).toBeTruthy();
			expect(account!.stats.clients).toBe(1);
			expect(account!.stats.projects).toBe(1);
			expect(account!.stats.activeProjects).toBe(1);
			expect(account!.stats.payments).toBe(1);
			// 2 × ₱10,000.00 agreed, ₱7,500.00 received.
			expect(account!.stats.trackedValueCents).toBe(2_000_000);
			expect(account!.stats.collectedCents).toBe(750_000);
			expect(account!.stats.outstandingCents).toBe(1_250_000);
		});

		it('never folds another account’s data into those totals', async () => {
			const account = await getAccount(subjectId);
			const bystander = await getAccount(bystanderId);
			expect(account!.stats.trackedValueCents).toBe(2_000_000);
			expect(bystander!.stats.trackedValueCents).toBe(9_900_000);
			expect(bystander!.stats.payments).toBe(0);
		});

		it('finds an account by email and filters by status', async () => {
			const found = await listAccounts({ search: subjectEmail });
			expect(found.map((row) => row.id)).toEqual([subjectId]);

			const suspendedOnly = await listAccounts({ search: subjectEmail, status: 'suspended' });
			expect(suspendedOnly).toEqual([]);
		});
	});

	describe('suspension', () => {
		afterEach(async () => {
			await reinstateUser(subjectId);
		});

		it('refuses when the typed email does not match', async () => {
			expect(await suspendUser(subjectId, 'someone-else@example.test')).toBe('email_mismatch');
			expect(await isUserSuspended(subjectId)).toBe(false);
		});

		it('refuses to suspend an operator', async () => {
			process.env.ADMIN_EMAILS = subjectEmail;
			try {
				expect(await suspendUser(subjectId, subjectEmail)).toBe('is_admin');
				expect(await isUserSuspended(subjectId)).toBe(false);
			} finally {
				process.env.ADMIN_EMAILS = 'nobody-here@example.test';
			}
		});

		it('suspends the account and ends its open sessions', async () => {
			await db.insert(session).values({
				id: `test-session-${randomUUID()}`,
				token: randomUUID(),
				userId: subjectId,
				expiresAt: new Date(Date.now() + 60 * 60 * 1000),
				updatedAt: new Date()
			});

			expect(await suspendUser(subjectId, subjectEmail)).toBe('ok');
			expect(await isUserSuspended(subjectId)).toBe(true);

			const remaining = await db.select().from(session).where(eq(session.userId, subjectId));
			expect(remaining).toEqual([]);
		});

		it('refuses a second suspension, then reinstates', async () => {
			expect(await suspendUser(subjectId, subjectEmail)).toBe('ok');
			expect(await suspendUser(subjectId, subjectEmail)).toBe('already');

			expect(await reinstateUser(subjectId)).toBe('ok');
			expect(await isUserSuspended(subjectId)).toBe(false);
		});

		it('reports a missing account rather than throwing', async () => {
			expect(await suspendUser('no-such-user', 'nobody@example.test')).toBe('not_found');
			expect(await reinstateUser('no-such-user')).toBe('not_found');
		});
	});

	describe('deletion', () => {
		// Deletion is destructive, so each case gets a throwaway victim with a
		// client and project — never the shared subject the other suites reuse.
		let victimId = '';
		let victimEmail = '';
		let victimClientId = '';

		beforeEach(async () => {
			victimId = `test-victim-${randomUUID()}`;
			victimEmail = `${victimId}@example.test`;
			await db.insert(user).values({ id: victimId, name: 'Victim', email: victimEmail });
			const [victimClient] = await db
				.insert(clients)
				.values({ userId: victimId, name: 'Victim Client' })
				.returning();
			victimClientId = victimClient.id;
			await createProject(victimId, {
				project: {
					clientId: victimClientId,
					name: 'Victim Project',
					description: null,
					startDate: null,
					agreedDeliveryDate: null,
					actualCompletionDate: null,
					status: 'ACTIVE'
				},
				items: [{ name: 'Work', description: null, quantity: 1, unitPrice: 500_000 }],
				adjustments: [],
				milestones: [],
				schedules: []
			});
		});

		afterEach(async () => {
			// Harmless if the test already deleted the victim.
			await db.delete(user).where(eq(user.id, victimId));
		});

		it('refuses a mismatched email and leaves everything intact', async () => {
			expect(await deleteAccount(victimId, 'wrong@example.test')).toBe('email_mismatch');
			expect((await db.select().from(user).where(eq(user.id, victimId))).length).toBe(1);
		});

		it('refuses to delete an operator', async () => {
			process.env.ADMIN_EMAILS = victimEmail;
			try {
				expect(await deleteAccount(victimId, victimEmail)).toBe('is_admin');
				expect((await db.select().from(user).where(eq(user.id, victimId))).length).toBe(1);
			} finally {
				process.env.ADMIN_EMAILS = 'nobody-here@example.test';
			}
		});

		it('deletes the account and cascades its clients and projects', async () => {
			expect(await deleteAccount(victimId, victimEmail)).toBe('ok');
			expect(await db.select().from(user).where(eq(user.id, victimId))).toEqual([]);
			expect(await db.select().from(clients).where(eq(clients.id, victimClientId))).toEqual([]);
			expect(await db.select().from(projects).where(eq(projects.clientId, victimClientId))).toEqual(
				[]
			);
		});

		it('reports a missing account rather than throwing', async () => {
			expect(await deleteAccount('no-such-user', 'nobody@example.test')).toBe('not_found');
		});
	});
});
