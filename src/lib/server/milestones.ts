import { and, asc, eq, sql } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { clients, milestones, projects } from '$lib/server/db/schema';
import { createActivity } from '$lib/server/activity';
import { isUuid, ownedProject } from '$lib/server/ownership';
import type { MilestoneStatus } from '$lib/types';
import type { MilestoneValues } from '$lib/validation/projects';

async function milestoneProjectId(userId: string, milestoneId: string): Promise<string | null> {
	if (!isUuid(milestoneId)) return null;
	const rows = await db
		.select({ projectId: milestones.projectId })
		.from(milestones)
		.innerJoin(projects, eq(milestones.projectId, projects.id))
		.innerJoin(clients, eq(projects.clientId, clients.id))
		.where(and(eq(milestones.id, milestoneId), eq(clients.userId, userId)))
		.limit(1);
	return rows[0]?.projectId ?? null;
}

export async function addMilestone(
	userId: string,
	projectId: string,
	values: MilestoneValues
): Promise<boolean> {
	const project = await ownedProject(userId, projectId);
	if (!project) return false;

	const [{ next }] = await db
		.select({ next: sql<number>`coalesce(max(${milestones.sortOrder}), -1) + 1` })
		.from(milestones)
		.where(eq(milestones.projectId, project.id));

	await db.transaction(async (tx) => {
		await tx.insert(milestones).values({
			projectId: project.id,
			name: values.name,
			description: values.description,
			startDate: values.startDate,
			dueDate: values.dueDate,
			status: values.status,
			completedAt: values.status === 'COMPLETED' ? new Date() : null,
			sortOrder: Number(next ?? 0)
		});
		await createActivity(tx, {
			projectId: project.id,
			eventType: 'MILESTONE_CREATED',
			description: `Milestone added: ${values.name}`,
			visibility: 'PUBLIC'
		});
	});
	return true;
}

export async function updateMilestone(
	userId: string,
	milestoneId: string,
	values: MilestoneValues
): Promise<boolean> {
	const projectId = await milestoneProjectId(userId, milestoneId);
	if (!projectId) return false;

	const existing = await db.query.milestones.findFirst({ where: (m) => eq(m.id, milestoneId) });
	if (!existing) return false;

	await db.transaction(async (tx) => {
		await tx
			.update(milestones)
			.set({
				name: values.name,
				description: values.description,
				startDate: values.startDate,
				dueDate: values.dueDate,
				status: values.status,
				completedAt: values.status === 'COMPLETED' ? (existing.completedAt ?? new Date()) : null,
				updatedAt: new Date()
			})
			.where(eq(milestones.id, milestoneId));

		if (existing.status !== values.status && values.status === 'COMPLETED') {
			await createActivity(tx, {
				projectId,
				eventType: 'MILESTONE_COMPLETED',
				description: `${values.name} milestone completed`,
				visibility: 'PUBLIC'
			});
		} else {
			await createActivity(tx, {
				projectId,
				eventType: 'MILESTONE_UPDATED',
				description: `Milestone updated: ${values.name}`
			});
		}
	});
	return true;
}

/** Toggles a milestone between COMPLETED and any other status. */
export async function setMilestoneStatus(
	userId: string,
	milestoneId: string,
	status: MilestoneStatus
): Promise<boolean> {
	const projectId = await milestoneProjectId(userId, milestoneId);
	if (!projectId) return false;

	const existing = await db.query.milestones.findFirst({ where: (m) => eq(m.id, milestoneId) });
	if (!existing) return false;

	await db.transaction(async (tx) => {
		await tx
			.update(milestones)
			.set({
				status,
				completedAt: status === 'COMPLETED' ? (existing.completedAt ?? new Date()) : null,
				updatedAt: new Date()
			})
			.where(eq(milestones.id, milestoneId));

		if (status === 'COMPLETED') {
			await createActivity(tx, {
				projectId,
				eventType: 'MILESTONE_COMPLETED',
				description: `${existing.name} milestone completed`,
				visibility: 'PUBLIC'
			});
		} else if (existing.status === 'COMPLETED') {
			await createActivity(tx, {
				projectId,
				eventType: 'MILESTONE_REOPENED',
				description: `${existing.name} milestone reopened`
			});
		} else {
			await createActivity(tx, {
				projectId,
				eventType: 'MILESTONE_UPDATED',
				description: `${existing.name} milestone marked ${status.toLowerCase().replace('_', ' ')}`
			});
		}
	});
	return true;
}

export async function deleteMilestone(userId: string, milestoneId: string): Promise<boolean> {
	const projectId = await milestoneProjectId(userId, milestoneId);
	if (!projectId) return false;

	await db.transaction(async (tx) => {
		const [removed] = await tx
			.delete(milestones)
			.where(eq(milestones.id, milestoneId))
			.returning({ name: milestones.name });
		await createActivity(tx, {
			projectId,
			eventType: 'MILESTONE_UPDATED',
			description: `Milestone removed: ${removed?.name ?? 'milestone'}`
		});
	});
	return true;
}

/**
 * Moves a milestone one position up or down by swapping sort orders with its
 * neighbour, inside a transaction so the ordering can never end up duplicated.
 */
export async function moveMilestone(
	userId: string,
	milestoneId: string,
	direction: 'up' | 'down'
): Promise<boolean> {
	const projectId = await milestoneProjectId(userId, milestoneId);
	if (!projectId) return false;

	const ordered = await db.query.milestones.findMany({
		where: (m) => eq(m.projectId, projectId),
		orderBy: (m) => [asc(m.sortOrder), asc(m.createdAt)]
	});

	const index = ordered.findIndex((m) => m.id === milestoneId);
	const target = direction === 'up' ? index - 1 : index + 1;
	if (index === -1 || target < 0 || target >= ordered.length) return false;

	await db.transaction(async (tx) => {
		// Normalise every row so pre-existing duplicate sort orders self-heal.
		const reordered = [...ordered];
		const [moved] = reordered.splice(index, 1);
		reordered.splice(target, 0, moved);
		for (const [position, row] of reordered.entries()) {
			if (row.sortOrder === position) continue;
			await tx
				.update(milestones)
				.set({ sortOrder: position, updatedAt: new Date() })
				.where(eq(milestones.id, row.id));
		}
	});
	return true;
}
