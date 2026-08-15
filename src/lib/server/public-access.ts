import { asc, desc, eq } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { getToday } from '$lib/server/time';
import { isUserSuspended } from '$lib/server/suspension';
import {
	isPubliclyAccessible,
	serializePublicProject,
	type PublicProject
} from '$lib/server/public-project';

/**
 * Loads a project by its share token and returns the strictly public
 * projection, or null when the token is unknown, sharing is off, or the project
 * is in a state that must never be shared.
 *
 * The private row never leaves this function: everything the route sees has
 * already passed through `serializePublicProject`.
 */
export async function loadPublicProject(token: string | undefined): Promise<PublicProject | null> {
	if (!token || token.length < 16 || token.length > 128) return null;

	const row = await db.query.projects.findFirst({
		where: (p) => eq(p.publicToken, token),
		with: {
			client: { columns: { name: true, userId: true } },
			items: true,
			adjustments: { orderBy: (a) => [asc(a.sortOrder)] },
			payments: { orderBy: (p) => [desc(p.paymentDate), desc(p.createdAt)] },
			milestones: { orderBy: (m) => [asc(m.sortOrder), asc(m.createdAt)] },
			activityEvents: { orderBy: (e) => [asc(e.createdAt)] },
			files: { columns: { id: true, paymentId: true } }
		}
	});

	if (!row) return null;
	if (!isPubliclyAccessible(row)) return null;

	/*
	 * A suspended account is off, including for the client holding its share
	 * link. Returning null lands on the same "unknown link" page an unshared
	 * project gets, which says nothing about why.
	 *
	 * Reading `userId` here is safe: `serializePublicProject` is a field-by-field
	 * whitelist, so the extra column cannot escape through the response.
	 */
	if (await isUserSuspended(row.client.userId)) return null;

	const filesByPayment = new Map<string, boolean>();
	for (const file of row.files) {
		if (file.paymentId) filesByPayment.set(file.paymentId, true);
	}

	return serializePublicProject({
		project: row,
		items: row.items,
		adjustments: row.adjustments,
		payments: row.payments,
		milestones: row.milestones,
		activityEvents: row.activityEvents,
		filesByPayment,
		clientName: row.client.name,
		today: getToday()
	});
}

/**
 * Resolves the file id of a publicly viewable proof for a payment, so the public
 * page can link to it without ever exposing private storage keys.
 */
export async function publicProofFileId(token: string, paymentId: string): Promise<string | null> {
	const row = await db.query.projects.findFirst({
		where: (p) => eq(p.publicToken, token),
		columns: { id: true, publicEnabled: true, publicToken: true, status: true },
		with: {
			files: { columns: { id: true, paymentId: true, createdAt: true } },
			payments: {
				columns: { id: true, status: true, visiblePublicly: true, showProof: true }
			}
		}
	});

	if (!row || !isPubliclyAccessible(row)) return null;

	const payment = row.payments.find((p) => p.id === paymentId);
	if (!payment || payment.status !== 'ACTIVE' || !payment.visiblePublicly || !payment.showProof) {
		return null;
	}

	const file = row.files
		.filter((f) => f.paymentId === paymentId)
		.sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)))[0];
	return file?.id ?? null;
}
