import { and, asc, desc, eq, ilike, inArray, or } from 'drizzle-orm';
import { activityEvents, clients } from '$lib/server/db/schema';
import { db } from '$lib/server/db';
import { getToday } from '$lib/server/time';
import { enrichProject, type EnrichedProject } from '$lib/server/projects';
import { isUuid } from '$lib/server/ownership';
import type {
	adjustments,
	milestones,
	payments,
	projectItems,
	projects
} from '$lib/server/db/schema';
import type { ClientStatus } from '$lib/types';
import type { ClientFormValues } from '$lib/validation/clients';

export type { EnrichedProject };

type ClientRowWithProjects = typeof clients.$inferSelect & {
	projects: (typeof projects.$inferSelect & {
		items: (typeof projectItems.$inferSelect)[];
		adjustments: (typeof adjustments.$inferSelect)[];
		payments: (typeof payments.$inferSelect)[];
		milestones: (typeof milestones.$inferSelect)[];
	})[];
};

export interface ClientWithSummary {
	client: typeof clients.$inferSelect;
	summary: {
		totalProjects: number;
		activeProjects: number;
		completedProjects: number;
		totalValueCents: number;
		totalPaidCents: number;
		outstandingCents: number;
	};
	projects: EnrichedProject[];
}

export interface ListClientsOptions {
	search?: string;
	status?: ClientStatus;
}

export async function listClients(
	userId: string,
	options: ListClientsOptions = {}
): Promise<ClientWithSummary[]> {
	const { search, status } = options;

	const rows = await db.query.clients.findMany({
		where: (c) =>
			and(
				eq(c.userId, userId),
				status ? eq(c.status, status) : undefined,
				search
					? or(
							ilike(c.name, `%${search}%`),
							ilike(c.company, `%${search}%`),
							ilike(c.email, `%${search}%`)
						)
					: undefined
			),
		orderBy: (c) => [asc(c.name)],
		with: {
			projects: {
				with: { items: true, adjustments: true, payments: true, milestones: true, schedules: true }
			}
		}
	});

	const today = getToday();
	return rows.map((row) => buildClientWithSummary(row, today));
}

export async function getClientWithProjects(
	userId: string,
	clientId: string
): Promise<ClientWithSummary | null> {
	// A forged id must read as "not found", never as a Postgres uuid cast error.
	if (!isUuid(clientId)) return null;

	const row = await db.query.clients.findFirst({
		where: (c) => and(eq(c.id, clientId), eq(c.userId, userId)),
		with: {
			projects: {
				orderBy: (p) => [desc(p.createdAt)],
				with: { items: true, adjustments: true, payments: true, milestones: true, schedules: true }
			}
		}
	});

	if (!row) return null;
	return buildClientWithSummary(row, getToday());
}

export async function getRecentActivity(userId: string, clientId: string, limit = 12) {
	if (!isUuid(clientId)) return null;

	const client = await db.query.clients.findFirst({
		where: (c) => and(eq(c.id, clientId), eq(c.userId, userId)),
		columns: { id: true }
	});
	if (!client) return null;

	const projectRows = await db.query.projects.findMany({
		where: (p) => eq(p.clientId, client.id),
		columns: { id: true, name: true }
	});
	const projectIds = projectRows.map((p) => p.id);
	if (projectIds.length === 0) return [];

	const events = await db.query.activityEvents.findMany({
		where: (e) => inArray(e.projectId, projectIds),
		orderBy: (e) => [desc(e.createdAt)],
		limit
	});

	const names = new Map(projectRows.map((p) => [p.id, p.name]));
	return events.map((e) => ({ ...e, projectName: names.get(e.projectId) ?? 'Unknown' }));
}

/** A single client row, only when it belongs to the user. */
export async function getOwnedClient(userId: string, clientId: string) {
	if (!isUuid(clientId)) return null;
	const row = await db.query.clients.findFirst({
		where: (c) => and(eq(c.id, clientId), eq(c.userId, userId))
	});
	return row ?? null;
}

/** Lightweight client list for pickers and filters. */
export async function listClientOptions(userId: string) {
	return db
		.select({ id: clients.id, name: clients.name, company: clients.company })
		.from(clients)
		.where(eq(clients.userId, userId))
		.orderBy(asc(clients.name));
}

export async function createClient(userId: string, values: ClientFormValues) {
	const [row] = await db
		.insert(clients)
		.values({ ...values, userId })
		.returning();
	return row;
}

export async function updateClient(userId: string, clientId: string, values: ClientFormValues) {
	if (!isUuid(clientId)) return null;

	const [row] = await db
		.update(clients)
		.set({ ...values, updatedAt: new Date() })
		.where(and(eq(clients.id, clientId), eq(clients.userId, userId)))
		.returning();
	return row ?? null;
}

export async function setClientStatus(userId: string, clientId: string, status: ClientStatus) {
	if (!isUuid(clientId)) return null;

	const [row] = await db
		.update(clients)
		.set({ status, updatedAt: new Date() })
		.where(and(eq(clients.id, clientId), eq(clients.userId, userId)))
		.returning();
	return row ?? null;
}

export async function deleteClient(userId: string, clientId: string): Promise<boolean> {
	if (!isUuid(clientId)) return false;

	const client = await db.query.clients.findFirst({
		where: (c) => and(eq(c.id, clientId), eq(c.userId, userId)),
		with: { projects: { columns: { id: true } } }
	});
	if (!client) return false;
	// Never permanently delete a client that has projects or financial records.
	if (client.projects.length > 0) return false;
	await db.delete(clients).where(and(eq(clients.id, clientId), eq(clients.userId, userId)));
	return true;
}

function buildClientWithSummary(row: ClientRowWithProjects, today: string): ClientWithSummary {
	const projects = row.projects.map((p) => enrichProject(p, today));

	let totalValueCents = 0;
	let totalPaidCents = 0;
	let outstandingCents = 0;
	let activeProjects = 0;
	let completedProjects = 0;

	for (const p of projects) {
		totalValueCents += p.financials.totalCents;
		totalPaidCents += p.financials.netPaidCents;
		outstandingCents += p.financials.outstandingCents;
		if (p.status === 'ACTIVE' || p.status === 'ON_HOLD') activeProjects += 1;
		if (p.status === 'COMPLETED') completedProjects += 1;
	}

	return {
		client: row,
		summary: {
			totalProjects: projects.length,
			activeProjects,
			completedProjects,
			totalValueCents,
			totalPaidCents,
			outstandingCents
		},
		projects
	};
}
