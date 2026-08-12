import { and, eq, isNotNull, ne } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { clients, projectNotes, projects } from '$lib/server/db/schema';
import { createActivity } from '$lib/server/activity';
import { isUuid, ownedProject } from '$lib/server/ownership';

/**
 * Internal notes on a project. Many per project; at most one pinned.
 *
 * Every mutation resolves the owning project first, so a forged id cannot reach
 * another account, and each one records its activity inside the same
 * transaction as the write it describes.
 */

async function noteProjectId(userId: string, noteId: string): Promise<string | null> {
	if (!isUuid(noteId)) return null;
	const rows = await db
		.select({ projectId: projectNotes.projectId })
		.from(projectNotes)
		.innerJoin(projects, eq(projectNotes.projectId, projects.id))
		.innerJoin(clients, eq(projects.clientId, clients.id))
		.where(and(eq(projectNotes.id, noteId), eq(clients.userId, userId)))
		.limit(1);
	return rows[0]?.projectId ?? null;
}

/** First line, trimmed — enough to identify the note in the timeline. */
function summarise(body: string): string {
	const line = body.trim().split('\n')[0];
	return line.length > 60 ? `${line.slice(0, 57)}…` : line;
}

export async function addNote(userId: string, projectId: string, body: string): Promise<boolean> {
	const project = await ownedProject(userId, projectId);
	if (!project) return false;

	await db.transaction(async (tx) => {
		await tx.insert(projectNotes).values({ projectId: project.id, body });
		await createActivity(tx, {
			projectId: project.id,
			eventType: 'NOTE_ADDED',
			description: `Note added: ${summarise(body)}`
		});
	});
	return true;
}

export async function updateNote(userId: string, noteId: string, body: string): Promise<boolean> {
	const projectId = await noteProjectId(userId, noteId);
	if (!projectId) return false;

	await db.transaction(async (tx) => {
		await tx
			.update(projectNotes)
			.set({ body, updatedAt: new Date() })
			.where(eq(projectNotes.id, noteId));
		await createActivity(tx, {
			projectId,
			eventType: 'NOTE_UPDATED',
			description: `Note updated: ${summarise(body)}`
		});
	});
	return true;
}

export async function deleteNote(userId: string, noteId: string): Promise<boolean> {
	const projectId = await noteProjectId(userId, noteId);
	if (!projectId) return false;

	await db.transaction(async (tx) => {
		const [removed] = await tx
			.delete(projectNotes)
			.where(eq(projectNotes.id, noteId))
			.returning({ body: projectNotes.body });
		await createActivity(tx, {
			projectId,
			eventType: 'NOTE_DELETED',
			description: `Note deleted: ${summarise(removed?.body ?? '')}`
		});
	});
	return true;
}

/**
 * Pins a note, clearing whatever was pinned before.
 *
 * Both writes happen in one transaction so "at most one pinned" is a property of
 * the data rather than something the interface is trusted to maintain.
 */
export async function pinNote(userId: string, noteId: string): Promise<boolean> {
	const projectId = await noteProjectId(userId, noteId);
	if (!projectId) return false;

	await db.transaction(async (tx) => {
		await tx
			.update(projectNotes)
			.set({ pinnedAt: null })
			.where(
				and(
					eq(projectNotes.projectId, projectId),
					ne(projectNotes.id, noteId),
					isNotNull(projectNotes.pinnedAt)
				)
			);
		await tx.update(projectNotes).set({ pinnedAt: new Date() }).where(eq(projectNotes.id, noteId));
	});
	return true;
}

export async function unpinNote(userId: string, noteId: string): Promise<boolean> {
	const projectId = await noteProjectId(userId, noteId);
	if (!projectId) return false;

	await db.update(projectNotes).set({ pinnedAt: null }).where(eq(projectNotes.id, noteId));
	return true;
}
