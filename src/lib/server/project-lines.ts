import { and, eq, sql } from 'drizzle-orm';
import { db } from '$lib/server/db';
import {
	adjustments,
	clients,
	paymentSchedules,
	projectItems,
	projects
} from '$lib/server/db/schema';
import { createActivity } from '$lib/server/activity';
import { isUuid, ownedProject } from '$lib/server/ownership';
import { formatMoney } from '$lib/utils/money';
import type { AdjustmentValues, ItemValues, ScheduleValues } from '$lib/validation/projects';

/**
 * CRUD for the line collections that hang off a project: pricing items,
 * financial adjustments, and payment-schedule entries. Every mutation resolves
 * the owning project first, so a forged id can never reach another account.
 */

async function itemProjectId(userId: string, itemId: string): Promise<string | null> {
	if (!isUuid(itemId)) return null;
	const rows = await db
		.select({ projectId: projectItems.projectId })
		.from(projectItems)
		.innerJoin(projects, eq(projectItems.projectId, projects.id))
		.innerJoin(clients, eq(projects.clientId, clients.id))
		.where(and(eq(projectItems.id, itemId), eq(clients.userId, userId)))
		.limit(1);
	return rows[0]?.projectId ?? null;
}

async function adjustmentProjectId(userId: string, adjustmentId: string): Promise<string | null> {
	if (!isUuid(adjustmentId)) return null;
	const rows = await db
		.select({ projectId: adjustments.projectId })
		.from(adjustments)
		.innerJoin(projects, eq(adjustments.projectId, projects.id))
		.innerJoin(clients, eq(projects.clientId, clients.id))
		.where(and(eq(adjustments.id, adjustmentId), eq(clients.userId, userId)))
		.limit(1);
	return rows[0]?.projectId ?? null;
}

async function scheduleProjectId(userId: string, scheduleId: string): Promise<string | null> {
	if (!isUuid(scheduleId)) return null;
	const rows = await db
		.select({ projectId: paymentSchedules.projectId })
		.from(paymentSchedules)
		.innerJoin(projects, eq(paymentSchedules.projectId, projects.id))
		.innerJoin(clients, eq(projects.clientId, clients.id))
		.where(and(eq(paymentSchedules.id, scheduleId), eq(clients.userId, userId)))
		.limit(1);
	return rows[0]?.projectId ?? null;
}

async function nextSortOrder(
	table: typeof projectItems | typeof adjustments | typeof paymentSchedules,
	projectId: string
): Promise<number> {
	const [row] = await db
		.select({ next: sql<number>`coalesce(max(${table.sortOrder}), -1) + 1` })
		.from(table)
		.where(eq(table.projectId, projectId));
	return Number(row?.next ?? 0);
}

// ------------------------------ Pricing items ------------------------------

export async function addProjectItem(
	userId: string,
	projectId: string,
	values: ItemValues
): Promise<boolean> {
	const project = await ownedProject(userId, projectId);
	if (!project) return false;

	const sortOrder = await nextSortOrder(projectItems, project.id);
	await db.transaction(async (tx) => {
		await tx.insert(projectItems).values({
			projectId: project.id,
			name: values.name,
			description: values.description,
			quantity: values.quantity,
			// The browser never supplies a total: it is always quantity x unit price.
			unitPriceCents: values.unitPrice,
			totalCents: values.quantity * values.unitPrice,
			sortOrder
		});
		await createActivity(tx, {
			projectId: project.id,
			eventType: 'ITEM_UPDATED',
			description: `Pricing item added: ${values.name}`
		});
	});
	return true;
}

export async function updateProjectItem(
	userId: string,
	itemId: string,
	values: ItemValues
): Promise<boolean> {
	const projectId = await itemProjectId(userId, itemId);
	if (!projectId) return false;

	await db.transaction(async (tx) => {
		await tx
			.update(projectItems)
			.set({
				name: values.name,
				description: values.description,
				quantity: values.quantity,
				unitPriceCents: values.unitPrice,
				totalCents: values.quantity * values.unitPrice,
				updatedAt: new Date()
			})
			.where(eq(projectItems.id, itemId));
		await createActivity(tx, {
			projectId,
			eventType: 'ITEM_UPDATED',
			description: `Pricing item updated: ${values.name}`
		});
	});
	return true;
}

export async function deleteProjectItem(userId: string, itemId: string): Promise<boolean> {
	const projectId = await itemProjectId(userId, itemId);
	if (!projectId) return false;

	await db.transaction(async (tx) => {
		const [removed] = await tx
			.delete(projectItems)
			.where(eq(projectItems.id, itemId))
			.returning({ name: projectItems.name });
		await createActivity(tx, {
			projectId,
			eventType: 'ITEM_UPDATED',
			description: `Pricing item removed: ${removed?.name ?? 'item'}`
		});
	});
	return true;
}

// ------------------------------- Adjustments -------------------------------

export async function addAdjustment(
	userId: string,
	projectId: string,
	values: AdjustmentValues
): Promise<boolean> {
	const project = await ownedProject(userId, projectId);
	if (!project) return false;

	const sortOrder = await nextSortOrder(adjustments, project.id);
	await db.transaction(async (tx) => {
		await tx.insert(adjustments).values({
			projectId: project.id,
			label: values.label,
			type: values.type,
			calcType: values.calcType,
			valueBps: values.valueBps,
			amountCents: values.amountCents,
			sortOrder
		});
		await createActivity(tx, {
			projectId: project.id,
			eventType: 'ADJUSTMENT_UPDATED',
			description: `Adjustment added: ${values.label}`
		});
	});
	return true;
}

export async function updateAdjustment(
	userId: string,
	adjustmentId: string,
	values: AdjustmentValues
): Promise<boolean> {
	const projectId = await adjustmentProjectId(userId, adjustmentId);
	if (!projectId) return false;

	await db.transaction(async (tx) => {
		await tx
			.update(adjustments)
			.set({
				label: values.label,
				type: values.type,
				calcType: values.calcType,
				valueBps: values.valueBps,
				amountCents: values.amountCents,
				updatedAt: new Date()
			})
			.where(eq(adjustments.id, adjustmentId));
		await createActivity(tx, {
			projectId,
			eventType: 'ADJUSTMENT_UPDATED',
			description: `Adjustment updated: ${values.label}`
		});
	});
	return true;
}

export async function deleteAdjustment(userId: string, adjustmentId: string): Promise<boolean> {
	const projectId = await adjustmentProjectId(userId, adjustmentId);
	if (!projectId) return false;

	await db.transaction(async (tx) => {
		const [removed] = await tx
			.delete(adjustments)
			.where(eq(adjustments.id, adjustmentId))
			.returning({ label: adjustments.label });
		await createActivity(tx, {
			projectId,
			eventType: 'ADJUSTMENT_UPDATED',
			description: `Adjustment removed: ${removed?.label ?? 'adjustment'}`
		});
	});
	return true;
}

// ----------------------------- Payment schedule -----------------------------

export async function addSchedule(
	userId: string,
	projectId: string,
	values: ScheduleValues
): Promise<boolean> {
	const project = await ownedProject(userId, projectId);
	if (!project) return false;

	const sortOrder = await nextSortOrder(paymentSchedules, project.id);
	await db.transaction(async (tx) => {
		await tx.insert(paymentSchedules).values({
			projectId: project.id,
			name: values.name,
			description: values.description,
			expectedAmountCents: values.expectedAmount,
			dueDate: values.dueDate,
			sortOrder
		});
		await createActivity(tx, {
			projectId: project.id,
			eventType: 'SCHEDULE_CREATED',
			description: `Scheduled ${formatMoney(values.expectedAmount)} for ${values.name}`,
			visibility: 'PUBLIC'
		});
	});
	return true;
}

export async function updateSchedule(
	userId: string,
	scheduleId: string,
	values: ScheduleValues
): Promise<boolean> {
	const projectId = await scheduleProjectId(userId, scheduleId);
	if (!projectId) return false;

	await db.transaction(async (tx) => {
		await tx
			.update(paymentSchedules)
			.set({
				name: values.name,
				description: values.description,
				expectedAmountCents: values.expectedAmount,
				dueDate: values.dueDate,
				updatedAt: new Date()
			})
			.where(eq(paymentSchedules.id, scheduleId));
		await createActivity(tx, {
			projectId,
			eventType: 'SCHEDULE_UPDATED',
			description: `Payment schedule updated: ${values.name}`
		});
	});
	return true;
}

/**
 * Schedule entries are cancelled rather than deleted so the agreed plan stays
 * auditable; cancelled entries drop out of the payment allocation.
 */
export async function cancelSchedule(userId: string, scheduleId: string): Promise<boolean> {
	const projectId = await scheduleProjectId(userId, scheduleId);
	if (!projectId) return false;

	await db.transaction(async (tx) => {
		const [row] = await tx
			.update(paymentSchedules)
			.set({ cancelledAt: new Date(), updatedAt: new Date() })
			.where(eq(paymentSchedules.id, scheduleId))
			.returning({ name: paymentSchedules.name });
		await createActivity(tx, {
			projectId,
			eventType: 'SCHEDULE_CANCELLED',
			description: `Payment schedule entry cancelled: ${row?.name ?? 'entry'}`
		});
	});
	return true;
}

export async function restoreSchedule(userId: string, scheduleId: string): Promise<boolean> {
	const projectId = await scheduleProjectId(userId, scheduleId);
	if (!projectId) return false;

	await db.transaction(async (tx) => {
		const [row] = await tx
			.update(paymentSchedules)
			.set({ cancelledAt: null, updatedAt: new Date() })
			.where(eq(paymentSchedules.id, scheduleId))
			.returning({ name: paymentSchedules.name });
		await createActivity(tx, {
			projectId,
			eventType: 'SCHEDULE_UPDATED',
			description: `Payment schedule entry restored: ${row?.name ?? 'entry'}`
		});
	});
	return true;
}
