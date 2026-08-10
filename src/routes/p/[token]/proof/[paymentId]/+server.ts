import { error } from '@sveltejs/kit';
import { contentDisposition, getPublicFile, readFileBody } from '$lib/server/files';
import { publicProofFileId } from '$lib/server/public-access';
import type { RequestHandler } from './$types';

/**
 * Payment proof for a public visitor. The file id is resolved server-side from
 * the share token and payment, so no storage key or database id is ever guessed
 * from the URL, and both the payment and the file are re-checked for visibility.
 */
export const GET: RequestHandler = async (event) => {
	const { token, paymentId } = event.params;

	const fileId = await publicProofFileId(token, paymentId);
	if (!fileId) throw error(404, 'Not found');

	const file = await getPublicFile(token, fileId);
	if (!file) throw error(404, 'Not found');

	const stored = await readFileBody(file);
	if (!stored) throw error(404, 'Not found');

	return new Response(new Uint8Array(stored.body), {
		headers: {
			'content-type': file.mimeType || stored.contentType,
			'content-length': String(stored.body.byteLength),
			'content-disposition': contentDisposition(file.originalName, true),
			'cache-control': 'private, no-store',
			'x-content-type-options': 'nosniff',
			'x-robots-tag': 'noindex, nofollow'
		}
	});
};
