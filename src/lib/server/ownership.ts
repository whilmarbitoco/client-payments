import { and, eq } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { clients, projects } from '$lib/server/db/schema';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Guards Postgres uuid columns against malformed ids from the browser. */
export function isUuid(value: string | undefined | null): value is string {
	return typeof value === 'string' && UUID_PATTERN.test(value);
}

export interface OwnedProject {
	id: string;
	clientId: string;
	name: string;
}

/**
 * Resolves a project only when it belongs to the given user. Every mutation on
 * a project child record must go through this first — projects are reachable
 * only through their client, so ownership is always an explicit join.
 */
export async function ownedProject(
	userId: string,
	projectId: string | undefined
): Promise<OwnedProject | null> {
	if (!isUuid(projectId)) return null;
	const rows = await db
		.select({ id: projects.id, clientId: projects.clientId, name: projects.name })
		.from(projects)
		.innerJoin(clients, eq(projects.clientId, clients.id))
		.where(and(eq(projects.id, projectId), eq(clients.userId, userId)))
		.limit(1);
	return rows[0] ?? null;
}

/** Resolves a client id only when it belongs to the given user. */
export async function ownedClient(
	userId: string,
	clientId: string | undefined
): Promise<string | null> {
	if (!isUuid(clientId)) return null;
	const rows = await db
		.select({ id: clients.id })
		.from(clients)
		.where(and(eq(clients.id, clientId), eq(clients.userId, userId)))
		.limit(1);
	return rows[0]?.id ?? null;
}
