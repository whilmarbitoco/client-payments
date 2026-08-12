import { describe, expect, it } from 'vitest';
import {
	ALLOWED_MIME_TYPES,
	MAX_FILE_BYTES,
	checkUploadedFile,
	safeFileName,
	sniffMimeType
} from '../src/lib/validation/files';

function fakeFile(options: { name?: string; type?: string; size: number }): File {
	const file = new File(['x'], options.name ?? 'proof.png', { type: options.type ?? 'image/png' });
	// Files are streamed, so only the reported size matters for the guard.
	Object.defineProperty(file, 'size', { value: options.size });
	return file;
}

describe('checkUploadedFile', () => {
	it('accepts every allowed type', () => {
		for (const type of ALLOWED_MIME_TYPES) {
			expect(checkUploadedFile(fakeFile({ type, size: 1024 })).ok).toBe(true);
		}
	});

	it('rejects a missing or empty file', () => {
		expect(checkUploadedFile(null).ok).toBe(false);
		expect(checkUploadedFile(fakeFile({ size: 0 })).ok).toBe(false);
	});

	it('rejects a file over the size limit', () => {
		const result = checkUploadedFile(fakeFile({ size: MAX_FILE_BYTES + 1 }));
		expect(result.ok).toBe(false);
		expect(result.message).toMatch(/too large/i);
	});

	it('rejects an executable disguised with an image name', () => {
		const result = checkUploadedFile(
			fakeFile({ name: 'invoice.png', type: 'application/x-msdownload', size: 2048 })
		);
		expect(result.ok).toBe(false);
		expect(result.message).toMatch(/unsupported/i);
	});
});

describe('safeFileName', () => {
	it('strips directory traversal from the reported name', () => {
		expect(safeFileName('../../etc/passwd')).toBe('passwd');
		expect(safeFileName(String.raw`C:\Users\me\proof.png`)).toBe('proof.png');
	});

	it('replaces characters that do not belong in a filename', () => {
		expect(safeFileName('re;ceipt<>.pdf')).toBe('re_ceipt_.pdf');
	});

	it('never returns an empty name', () => {
		expect(safeFileName('///')).toBe('file');
	});
});

describe('sniffMimeType', () => {
	const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
	const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
	const gif = Buffer.from('GIF89a....', 'latin1');
	const webp = Buffer.concat([
		Buffer.from('RIFF', 'latin1'),
		Buffer.from([0, 0, 0, 0]),
		Buffer.from('WEBP', 'latin1')
	]);
	const pdf = Buffer.from('%PDF-1.7', 'latin1');

	it('identifies each accepted format from its bytes', () => {
		expect(sniffMimeType(jpeg)).toBe('image/jpeg');
		expect(sniffMimeType(png)).toBe('image/png');
		expect(sniffMimeType(gif)).toBe('image/gif');
		expect(sniffMimeType(webp)).toBe('image/webp');
		expect(sniffMimeType(pdf)).toBe('application/pdf');
	});

	it('is not fooled by a claimed content type', () => {
		// The browser can say anything; an executable renamed to .png must not pass.
		const executable = Buffer.from([0x4d, 0x5a, 0x90, 0x00]);
		expect(sniffMimeType(executable)).toBeNull();
	});

	it('rejects an SVG, which would be a stored-XSS vector served inline', () => {
		expect(
			sniffMimeType(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg">', 'latin1'))
		).toBeNull();
	});

	it('returns null rather than throwing on a truncated file', () => {
		expect(sniffMimeType(Buffer.alloc(0))).toBeNull();
		expect(sniffMimeType(Buffer.from([0xff]))).toBeNull();
	});

	it('only claims types the upload path accepts', () => {
		for (const buffer of [jpeg, png, gif, webp, pdf]) {
			const detected = sniffMimeType(buffer);
			expect(ALLOWED_MIME_TYPES).toContain(detected);
		}
	});
});
