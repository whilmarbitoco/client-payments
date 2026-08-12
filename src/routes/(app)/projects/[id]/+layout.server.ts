import { error } from '@sveltejs/kit';
import { requireUser } from '$lib/server/auth-helpers';
import { getProjectDetail, publicOrigin } from '$lib/server/projects';
import type { LayoutServerLoad } from './$types';

/**
 * Loaded once for every tab, so switching between them does not refetch the
 * project and each tab page only has to render its own sections.
 */
export const load: LayoutServerLoad = async (event) => {
	const user = requireUser(event);
	const detail = await getProjectDetail(user.id, event.params.id, publicOrigin(event.url.origin));
	if (!detail) throw error(404, 'Project not found');
	return { ...detail, timeZone: event.locals.timeZone };
};
