import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { clients, files, payments, projects } from '$lib/server/db/schema';
import { createActivity } from '$lib/server/activity';
import { isUuid, ownedProject } from '$lib/server/ownership';
import { deleteFile, getFile, storageKey, uploadFile } from '$lib/server/storage';
import { checkUploadedFile, safeFileName } from '$lib/validation/files';
import type { FileUploadValues } from '$lib/validation/files';

type FileRow = typeof files.$inferSelect;

export interface UploadResult {
	ok: boolean;
	message?: string;
	fileId?: string;
}

/**
 * Uploads a project file to object storage and records its metadata. The stored
 * key is derived server-side from ids only, so a crafted filename can never
 * escape the project prefix.
 */
export async function uploadProjectFile(
	userId: string,
	projectId: string,
	file: File | null,
	values: FileUploadValues
): Promise<UploadResult> {
	const project = await ownedProject(userId, projectId);
	if (!project) return { ok: false, message: 'Project not found.' };

	const check = checkUploadedFile(file);
	if (!check.ok || !file) return { ok: false, message: check.message };

	// A proof may only be attached to a payment on this same project.
	let paymentId: string | null = null;
	if (values.paymentId) {
		const [row] = await db
			.select({ id: payments.id })
			.from(payments)
			.where(and(eq(payments.id, values.paymentId), eq(payments.projectId, project.id)))
			.limit(1);
		if (!row) return { ok: false, message: 'Payment not found.' };
		paymentId = row.id;
	}

	const fileId = randomUUID();
	const key = storageKey(project.id, fileId);
	const buffer = Buffer.from(await file.arrayBuffer());

	await uploadFile({ key, body: buffer, contentType: file.type });

	await db.transaction(async (tx) => {
		await tx.insert(files).values({
			id: fileId,
			projectId: project.id,
			paymentId,
			category: values.category,
			originalName: safeFileName(file.name),
			mimeType: file.type,
			sizeBytes: buffer.byteLength,
			storageKey: key,
			visibility: values.visibility
		});

		await createActivity(tx, {
			projectId: project.id,
			eventType: paymentId ? 'PAYMENT_PROOF_UPLOADED' : 'FILE_UPLOADED',
			description: paymentId
				? `Payment proof uploaded: ${safeFileName(file.name)}`
				: `File uploaded: ${safeFileName(file.name)}`,
			metadata: { fileId, paymentId }
		});
	});

	return { ok: true, fileId };
}

/** Resolves a file only when its project belongs to the user. */
export async function getOwnedFile(userId: string, fileId: string): Promise<FileRow | null> {
	if (!isUuid(fileId)) return null;
	const rows = await db
		.select({ file: files })
		.from(files)
		.innerJoin(projects, eq(files.projectId, projects.id))
		.innerJoin(clients, eq(projects.clientId, clients.id))
		.where(and(eq(files.id, fileId), eq(clients.userId, userId)))
		.limit(1);
	return rows[0]?.file ?? null;
}

export async function deleteProjectFile(userId: string, fileId: string): Promise<boolean> {
	const file = await getOwnedFile(userId, fileId);
	if (!file) return false;

	await db.transaction(async (tx) => {
		await tx.delete(files).where(eq(files.id, fileId));
		await createActivity(tx, {
			projectId: file.projectId,
			eventType: 'FILE_UPLOADED',
			description: `File removed: ${file.originalName}`,
			metadata: { fileId }
		});
	});

	// Storage cleanup runs after the metadata is gone; a stray object is harmless.
	try {
		await deleteFile(file.storageKey);
	} catch {
		// The record is already removed; object cleanup can be retried out of band.
	}
	return true;
}

/**
 * Resolves a file for a public visitor holding a share token. A file is public
 * only when its project sharing is on AND either the file is explicitly PUBLIC
 * or it is the proof of a payment the owner chose to publish with proof shown.
 */
export async function getPublicFile(token: string, fileId: string): Promise<FileRow | null> {
	if (!isUuid(fileId) || !token) return null;

	const rows = await db
		.select({ file: files, payment: payments, project: projects })
		.from(files)
		.innerJoin(projects, eq(files.projectId, projects.id))
		.leftJoin(payments, eq(files.paymentId, payments.id))
		.where(
			and(eq(files.id, fileId), eq(projects.publicToken, token), eq(projects.publicEnabled, true))
		)
		.limit(1);

	const row = rows[0];
	if (!row) return null;
	if (row.project.status === 'DRAFT' || row.project.status === 'CANCELLED') return null;

	if (row.payment) {
		const visible =
			row.payment.status === 'ACTIVE' && row.payment.visiblePublicly && row.payment.showProof;
		return visible ? row.file : null;
	}

	return row.file.visibility === 'PUBLIC' ? row.file : null;
}

/** Streams the stored bytes for a file record. */
export async function readFileBody(file: FileRow) {
	return getFile(file.storageKey);
}

/** Content-Disposition value that survives odd characters in the filename. */
export function contentDisposition(name: string, inline: boolean): string {
	const ascii = name.replace(/[^\x20-\x7e]/g, '_').replace(/"/g, "'");
	return `${inline ? 'inline' : 'attachment'}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}
