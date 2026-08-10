import { error } from '@sveltejs/kit';
import { contentDisposition, getOwnedFile, readFileBody } from '$lib/server/files';
import type { RequestHandler } from './$types';

/**
 * Private file download. Storage keys are never exposed: the browser only ever
 * sees a file id, and every request re-checks ownership.
 */
export const GET: RequestHandler = async (event) => {
	if (!event.locals.user) throw error(401, 'Not signed in');

	const file = await getOwnedFile(event.locals.user.id, event.params.id);
	if (!file) throw error(404, 'File not found');

	const stored = await readFileBody(file);
	if (!stored) throw error(404, 'File not found');

	return new Response(new Uint8Array(stored.body), {
		headers: {
			'content-type': file.mimeType || stored.contentType,
			'content-length': String(stored.body.byteLength),
			'content-disposition': contentDisposition(file.originalName, true),
			'cache-control': 'private, max-age=0, must-revalidate',
			'x-content-type-options': 'nosniff'
		}
	});
};
