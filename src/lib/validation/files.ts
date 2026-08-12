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

/**
 * Identifies a file from its leading bytes.
 *
 * The browser-supplied `file.type` is just a claim: a request can label anything
 * `image/png`. What actually gets stored and served is decided here.
 */
export function sniffMimeType(buffer: Buffer): string | null {
	const startsWith = (...bytes: number[]) => bytes.every((byte, index) => buffer[index] === byte);
	const ascii = (offset: number, text: string) =>
		buffer.subarray(offset, offset + text.length).toString('latin1') === text;

	if (startsWith(0xff, 0xd8, 0xff)) return 'image/jpeg';
	if (startsWith(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png';
	if (ascii(0, 'GIF87a') || ascii(0, 'GIF89a')) return 'image/gif';
	if (ascii(0, 'RIFF') && ascii(8, 'WEBP')) return 'image/webp';
	if (ascii(0, '%PDF-')) return 'application/pdf';
	return null;
}

/**
 * Formats sharp re-encodes to drop metadata. GIF carries no EXIF and PDF cannot
 * be processed this way, so both are stored as received.
 */
export const STRIPPABLE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
