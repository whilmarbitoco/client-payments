import { z } from 'zod';
import { FILE_CATEGORIES, FILE_VISIBILITIES } from '$lib/types';
import { uuid } from './common';

/** 10 MB — payment proofs are phone screenshots, not archives. */
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

/**
 * Allowed upload types. Images cover the MVP payment-proof use case; PDF is
 * included so contracts and receipts work without a schema change.
 */
export const ALLOWED_MIME_TYPES = [
	'image/jpeg',
	'image/png',
	'image/webp',
	'image/gif',
	'application/pdf'
] as const;

export const fileUploadSchema = z.object({
	category: z.enum(FILE_CATEGORIES, { error: 'Select a valid file category.' }),
	visibility: z.enum(FILE_VISIBILITIES, { error: 'Select a valid visibility.' }),
	paymentId: uuid('Payment')
		.optional()
		.or(z.literal(''))
		.transform((v) => v || null)
});

export type FileUploadValues = z.output<typeof fileUploadSchema>;

export interface FileCheckResult {
	ok: boolean;
	message?: string;
}

/** Validates the uploaded blob itself: presence, size, and declared MIME type. */
export function checkUploadedFile(file: File | null): FileCheckResult {
	if (!file || file.size === 0) return { ok: false, message: 'Choose a file to upload.' };
	if (file.size > MAX_FILE_BYTES) {
		return { ok: false, message: 'File is too large. The maximum size is 10 MB.' };
	}
	if (!ALLOWED_MIME_TYPES.includes(file.type as (typeof ALLOWED_MIME_TYPES)[number])) {
		return { ok: false, message: 'Unsupported file type. Upload a JPEG, PNG, WebP, GIF, or PDF.' };
	}
	return { ok: true };
}

/** Strips any path components a browser may include in the reported filename. */
export function safeFileName(name: string): string {
	const base = name.split(/[\\/]/).pop() ?? 'file';
	return base.replace(/[^\w.\- ]+/g, '_').slice(0, 200) || 'file';
}
