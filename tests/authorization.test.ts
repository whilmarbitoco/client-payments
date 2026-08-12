import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq, inArray } from 'drizzle-orm';

/**
 * Integration tests for the access-control rules in section 56 of the spec:
 * one account must never reach another account's project, and a public share
 * token must only expose what was explicitly published.
 *
 * These run against the development database. When DATABASE_URL is absent —
 * a machine without Postgres running — the suite is skipped rather than failed.
 */
const hasDatabase = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDatabase)('authorization', async () => {
	const { db } = await import('$lib/server/db');
	const { clients, projects, user } = await import('$lib/server/db/schema');
	const { createProject, getProjectDetail, deleteProject, setProjectStatus, updatePublicSharing } =
		await import('$lib/server/projects');
	const { addProjectItem } = await import('$lib/server/project-lines');
	const { addNote } = await import('$lib/server/project-notes');
	const { recordPayment, voidPayment } = await import('$lib/server/payments');
	const { addMilestone } = await import('$lib/server/milestones');
	const { loadPublicProject } = await import('$lib/server/public-access');

	const ownerId = `test-owner-${randomUUID()}`;
	const intruderId = `test-intruder-${randomUUID()}`;
	const ORIGIN = 'http://localhost:5173';

	let ownerClientId = '';
	let intruderClientId = '';
	let projectId = '';
	let paymentId = '';

	beforeAll(async () => {
		await db.insert(user).values([
			{ id: ownerId, name: 'Owner', email: `${ownerId}@example.test` },
			{ id: intruderId, name: 'Intruder', email: `${intruderId}@example.test` }
		]);

		const [ownerClient] = await db
			.insert(clients)
			.values({ userId: ownerId, name: 'Owner Client' })
			.returning();
		ownerClientId = ownerClient.id;

		const [intruderClient] = await db
			.insert(clients)
			.values({ userId: intruderId, name: 'Intruder Client' })
			.returning();
		intruderClientId = intruderClient.id;

		const created = await createProject(ownerId, {
			project: {
				clientId: ownerClientId,
				name: 'Confidential Project',
				description: 'Public blurb',
				startDate: '2026-07-01',
				agreedDeliveryDate: '2026-08-01',
				actualCompletionDate: null,
				status: 'ACTIVE'
			},
			items: [{ name: 'Build', description: null, quantity: 1, unitPrice: 4_500_000 }],
			adjustments: [],
			milestones: [
				{
					name: 'Planning',
					description: null,
					startDate: null,
					dueDate: '2026-07-15',
					status: 'COMPLETED'
				}
			],
			schedules: []
		});
		expect(created).toBeTruthy();
		projectId = created!;

		await addNote(ownerId, projectId, 'Client still owes API credentials.');

		const payment = await recordPayment(ownerId, projectId, {
			paymentDate: '2026-07-26',
			amount: 2_500_000,
			method: 'GCASH',
			type: 'DOWN_PAYMENT',
			reference: 'SECRET-REF',
			description: null,
			payerName: 'John Doe',
			notes: 'Internal payment note.',
			visiblePublicly: false,
			showPayer: false,
			showReference: false,
			showProof: false
		});
		expect(payment).toBeTruthy();
		paymentId = payment!;
	});

	afterAll(async () => {
		await db.delete(clients).where(inArray(clients.id, [ownerClientId, intruderClientId]));
		await db.delete(user).where(inArray(user.id, [ownerId, intruderId]));
	});

	describe('cross-account access', () => {
		it('lets the owner read their own project', async () => {
			const detail = await getProjectDetail(ownerId, projectId, ORIGIN);
			expect(detail?.project.name).toBe('Confidential Project');
		});

		it('hides the project from another user', async () => {
			expect(await getProjectDetail(intruderId, projectId, ORIGIN)).toBeNull();
		});

		it('refuses writes from another user', async () => {
			const added = await addProjectItem(intruderId, projectId, {
				name: 'Injected item',
				description: null,
				quantity: 1,
				unitPrice: 100
			});
			expect(added).toBe(false);

			expect(
				await addMilestone(intruderId, projectId, {
					name: 'Injected milestone',
					description: null,
					startDate: null,
					dueDate: null,
					status: 'PENDING'
				})
			).toBe(false);

			expect(await setProjectStatus(intruderId, projectId, 'CANCELLED')).toBe(false);
			expect(await updatePublicSharing(intruderId, projectId, 'enable')).toBeNull();
			expect(await deleteProject(intruderId, projectId)).toBe('not_found');

			// Nothing the intruder attempted reached the project.
			const detail = await getProjectDetail(ownerId, projectId, ORIGIN);
			expect(detail?.items).toHaveLength(1);
			expect(detail?.milestones).toHaveLength(1);
			expect(detail?.project.status).toBe('ACTIVE');
			expect(detail?.publicUrl).toBeNull();
		});

		it('refuses to modify another user payments', async () => {
			expect(await voidPayment(intruderId, paymentId)).toBe(false);
			const detail = await getProjectDetail(ownerId, projectId, ORIGIN);
			expect(detail?.payments[0].status).toBe('ACTIVE');
		});

		it('rejects malformed ids instead of erroring', async () => {
			expect(await getProjectDetail(ownerId, 'not-a-uuid', ORIGIN)).toBeNull();
			expect(
				await addProjectItem(ownerId, 'not-a-uuid', {
					name: 'x',
					description: null,
					quantity: 1,
					unitPrice: 1
				})
			).toBe(false);
		});
	});

	describe('public share tokens', () => {
		it('returns nothing while sharing is off', async () => {
			const detail = await getProjectDetail(ownerId, projectId, ORIGIN);
			expect(detail?.publicUrl).toBeNull();
		});

		it('serves the project once sharing is enabled', async () => {
			const result = await updatePublicSharing(ownerId, projectId, 'enable');
			expect(result?.publicEnabled).toBe(true);
			expect(result?.publicToken).toBeTruthy();

			const publicProject = await loadPublicProject(result!.publicToken!);
			expect(publicProject?.name).toBe('Confidential Project');
		});

		it('never exposes internal notes or unpublished payments', async () => {
			const [row] = await db
				.select({ token: projects.publicToken })
				.from(projects)
				.where(eq(projects.id, projectId));
			const publicProject = await loadPublicProject(row.token!);

			expect(publicProject).toBeTruthy();
			// The payment above was recorded without public visibility.
			expect(publicProject!.payments).toHaveLength(0);

			const serialized = JSON.stringify(publicProject);
			expect(serialized).not.toContain('API credentials');
			expect(serialized).not.toContain('SECRET-REF');
			expect(serialized).not.toContain('Internal payment note');
			expect(serialized).not.toContain(projectId);

			// Totals are still published, because the client needs them.
			expect(publicProject!.financials.totalCents).toBe(4_500_000);
		});

		it('rejects an unknown token', async () => {
			expect(await loadPublicProject('not-a-real-token-value-at-all')).toBeNull();
			expect(await loadPublicProject('')).toBeNull();
			expect(await loadPublicProject(undefined)).toBeNull();
		});

		it('invalidates the previous link when the token is regenerated', async () => {
			const [before] = await db
				.select({ token: projects.publicToken })
				.from(projects)
				.where(eq(projects.id, projectId));

			const regenerated = await updatePublicSharing(ownerId, projectId, 'regenerate');
			expect(regenerated?.publicToken).not.toBe(before.token);

			expect(await loadPublicProject(before.token!)).toBeNull();
			expect(await loadPublicProject(regenerated!.publicToken!)).toBeTruthy();
		});

		it('stops serving the project once sharing is disabled', async () => {
			const [row] = await db
				.select({ token: projects.publicToken })
				.from(projects)
				.where(eq(projects.id, projectId));

			await updatePublicSharing(ownerId, projectId, 'disable');
			expect(await loadPublicProject(row.token!)).toBeNull();
		});
	});
});
