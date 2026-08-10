import { describe, expect, it } from 'vitest';
import {
	ALLOWED_MIME_TYPES,
	MAX_FILE_BYTES,
	checkUploadedFile,
	safeFileName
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
