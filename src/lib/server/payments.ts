import { and, asc, desc, eq, gte, ilike, lte, or, sql } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { clients, files, payments, projects } from '$lib/server/db/schema';
import { createActivity } from '$lib/server/activity';
import { isUuid, ownedProject } from '$lib/server/ownership';
import { formatMoney, parseMoneyToCents } from '$lib/utils/money';
import { paymentMethodLabel, paymentTypeLabel } from '$lib/utils/labels';
import { isValidDate } from '$lib/validation/common';
import type { PaymentMethod, PaymentType } from '$lib/types';
import type { PaymentFormValues } from '$lib/validation/payments';

type PaymentRow = typeof payments.$inferSelect;

async function paymentProjectId(userId: string, paymentId: string): Promise<string | null> {
	if (!isUuid(paymentId)) return null;
	const rows = await db
		.select({ projectId: payments.projectId })
		.from(payments)
		.innerJoin(projects, eq(payments.projectId, projects.id))
		.innerJoin(clients, eq(projects.clientId, clients.id))
		.where(and(eq(payments.id, paymentId), eq(clients.userId, userId)))
		.limit(1);
	return rows[0]?.projectId ?? null;
}

function paymentDescription(values: PaymentFormValues): string {
	const kind = values.type === 'REFUND' ? 'refunded' : 'received';
	return `${formatMoney(values.amount)} ${kind} — ${paymentTypeLabel(values.type)} via ${paymentMethodLabel(values.method)}`;
}

/**
 * Records a payment against a project and writes the matching activity event in
 * the same transaction, so the audit trail can never drift from the ledger.
 * Returns the new payment id, or null when the project is not the user's.
 */
export async function recordPayment(
	userId: string,
	projectId: string,
	values: PaymentFormValues
): Promise<string | null> {
	const project = await ownedProject(userId, projectId);
	if (!project) return null;

	return db.transaction(async (tx) => {
		const [row] = await tx
			.insert(payments)
			.values({
				projectId: project.id,
				paymentDate: values.paymentDate,
				amountCents: values.amount,
				method: values.method,
				type: values.type,
				reference: values.reference,
				description: values.description,
				payerName: values.payerName,
				notes: values.notes,
				visiblePublicly: values.visiblePublicly,
				showPayer: values.showPayer,
				showReference: values.showReference,
				showProof: values.showProof
			})
			.returning();

		await createActivity(tx, {
			projectId: project.id,
			eventType: 'PAYMENT_CREATED',
			description: paymentDescription(values),
			// A payment only reaches the public timeline when the payment itself is public.
			visibility: values.visiblePublicly ? 'PUBLIC' : 'INTERNAL',
			metadata: { paymentId: row.id, amountCents: values.amount, type: values.type }
		});

		return row.id;
	});
}

export async function updatePayment(
	userId: string,
	paymentId: string,
	values: PaymentFormValues
): Promise<boolean> {
	const projectId = await paymentProjectId(userId, paymentId);
	if (!projectId) return false;

	await db.transaction(async (tx) => {
		await tx
			.update(payments)
			.set({
				paymentDate: values.paymentDate,
				amountCents: values.amount,
				method: values.method,
				type: values.type,
				reference: values.reference,
				description: values.description,
				payerName: values.payerName,
				notes: values.notes,
				visiblePublicly: values.visiblePublicly,
				showPayer: values.showPayer,
				showReference: values.showReference,
				showProof: values.showProof,
				updatedAt: new Date()
			})
			.where(eq(payments.id, paymentId));

		await createActivity(tx, {
			projectId,
			eventType: 'PAYMENT_UPDATED',
			description: `Payment updated: ${formatMoney(values.amount)}`,
			metadata: { paymentId }
		});
	});
	return true;
}

/**
 * Voids a payment. Financial history is never deleted: the row stays, drops out
 * of every calculation, and the void itself is recorded as activity.
 */
export async function voidPayment(userId: string, paymentId: string): Promise<boolean> {
	const projectId = await paymentProjectId(userId, paymentId);
	if (!projectId) return false;

	await db.transaction(async (tx) => {
		const [row] = await tx
			.update(payments)
			.set({
				status: 'VOIDED',
				voidedAt: new Date(),
				visiblePublicly: false,
				updatedAt: new Date()
			})
			.where(and(eq(payments.id, paymentId), eq(payments.status, 'ACTIVE')))
			.returning({ amountCents: payments.amountCents });
		if (!row) return;
		await createActivity(tx, {
			projectId,
			eventType: 'PAYMENT_VOIDED',
			description: `Payment voided: ${formatMoney(row.amountCents)}`,
			metadata: { paymentId }
		});
	});
	return true;
}

export async function getOwnedPayment(
	userId: string,
	paymentId: string
): Promise<PaymentRow | null> {
	const projectId = await paymentProjectId(userId, paymentId);
	if (!projectId) return null;
	const row = await db.query.payments.findFirst({ where: (p) => eq(p.id, paymentId) });
	return row ?? null;
}

// ------------------------------ Payment search ------------------------------

export interface PaymentFilters {
	search?: string;
	projectId?: string;
	method?: PaymentMethod;
	type?: PaymentType;
	from?: string;
	to?: string;
	minAmount?: string;
	maxAmount?: string;
	page?: number;
	pageSize?: number;
}

export interface PaymentListRow {
	payment: PaymentRow;
	projectId: string;
	projectName: string;
	clientId: string;
	clientName: string;
	proofFileId: string | null;
}

export interface PaymentListResult {
	rows: PaymentListRow[];
	total: number;
	page: number;
	pageSize: number;
	pageCount: number;
	totals: { receivedCents: number; refundedCents: number; netCents: number };
}

/** Postgres `integer` bounds; `amount_cents` cannot be compared beyond these. */
const INT4_MIN = -2_147_483_648;
const INT4_MAX = 2_147_483_647;

/**
 * Parses an amount filter into centavos, clamped to what the column can hold.
 * An out-of-range figure narrows or widens the search instead of failing the
 * whole query with a numeric overflow.
 */
function filterCents(raw: string | undefined): number | null {
	if (!raw) return null;
	const cents = parseMoneyToCents(raw);
	if (cents === null) return null;
	return Math.min(INT4_MAX, Math.max(INT4_MIN, cents));
}

/** Searches every payment the user owns, across all projects. */
export async function listPayments(
	userId: string,
	filters: PaymentFilters = {}
): Promise<PaymentListResult> {
	const page = Math.max(1, filters.page ?? 1);
	const pageSize = Math.min(100, Math.max(5, filters.pageSize ?? 25));

	const minCents = filterCents(filters.minAmount);
	const maxCents = filterCents(filters.maxAmount);

	const where = and(
		eq(clients.userId, userId),
		filters.projectId && isUuid(filters.projectId)
			? eq(payments.projectId, filters.projectId)
			: undefined,
		filters.method ? eq(payments.method, filters.method) : undefined,
		filters.type ? eq(payments.type, filters.type) : undefined,
		filters.from && isValidDate(filters.from) ? gte(payments.paymentDate, filters.from) : undefined,
		filters.to && isValidDate(filters.to) ? lte(payments.paymentDate, filters.to) : undefined,
		minCents !== null ? gte(payments.amountCents, minCents) : undefined,
		maxCents !== null ? lte(payments.amountCents, maxCents) : undefined,
		filters.search
			? or(
					ilike(payments.reference, `%${filters.search}%`),
					ilike(payments.payerName, `%${filters.search}%`),
					ilike(payments.description, `%${filters.search}%`),
					ilike(projects.name, `%${filters.search}%`),
					ilike(clients.name, `%${filters.search}%`)
				)
			: undefined
	);

	const [counts] = await db
		.select({
			total: sql<number>`count(*)`,
			received: sql<number>`coalesce(sum(case when ${payments.status} = 'ACTIVE' and ${payments.type} <> 'REFUND' then ${payments.amountCents} else 0 end), 0)`,
			refunded: sql<number>`coalesce(sum(case when ${payments.status} = 'ACTIVE' and ${payments.type} = 'REFUND' then ${payments.amountCents} else 0 end), 0)`
		})
		.from(payments)
		.innerJoin(projects, eq(payments.projectId, projects.id))
		.innerJoin(clients, eq(projects.clientId, clients.id))
		.where(where);

	const total = Number(counts?.total ?? 0);
	const pageCount = Math.max(1, Math.ceil(total / pageSize));
	const current = Math.min(page, pageCount);

	const rows = await db
		.select({
			payment: payments,
			projectId: projects.id,
			projectName: projects.name,
			clientId: clients.id,
			clientName: clients.name,
			proofFileId: sql<
				string | null
			>`(select ${files.id} from ${files} where ${files.paymentId} = ${payments.id} order by ${files.createdAt} asc limit 1)`
		})
		.from(payments)
		.innerJoin(projects, eq(payments.projectId, projects.id))
		.innerJoin(clients, eq(projects.clientId, clients.id))
		.where(where)
		.orderBy(desc(payments.paymentDate), desc(payments.createdAt))
		.limit(pageSize)
		.offset((current - 1) * pageSize);

	const receivedCents = Number(counts?.received ?? 0);
	const refundedCents = Number(counts?.refunded ?? 0);

	return {
		rows,
		total,
		page: current,
		pageSize,
		pageCount,
		totals: { receivedCents, refundedCents, netCents: receivedCents - refundedCents }
	};
}

/** Recent payments across all projects, for the dashboard. */
export async function listRecentPayments(userId: string, limit = 5): Promise<PaymentListRow[]> {
	return db
		.select({
			payment: payments,
			projectId: projects.id,
			projectName: projects.name,
			clientId: clients.id,
			clientName: clients.name,
			proofFileId: sql<string | null>`null`
		})
		.from(payments)
		.innerJoin(projects, eq(payments.projectId, projects.id))
		.innerJoin(clients, eq(projects.clientId, clients.id))
		.where(and(eq(clients.userId, userId), eq(payments.status, 'ACTIVE')))
		.orderBy(desc(payments.paymentDate), desc(payments.createdAt))
		.limit(limit);
}

/** Ascending payment order used when allocating money to schedule entries. */
export const scheduleAllocationOrder = [asc(payments.paymentDate), asc(payments.createdAt)];
