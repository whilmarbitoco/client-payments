import { error } from '@sveltejs/kit';
import { loadPublicProject } from '$lib/server/public-access';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const project = await loadPublicProject(event.params.token);

	// A missing, disabled, or rotated token is indistinguishable from a wrong one.
	if (!project) throw error(404, 'This project link is no longer available.');

	event.setHeaders({ 'cache-control': 'private, no-store' });

	return { project, token: event.params.token, timeZone: event.locals.timeZone };
};
