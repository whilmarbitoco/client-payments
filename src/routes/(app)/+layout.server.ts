import { redirect } from '@sveltejs/kit';
import { getFlashMessage } from '$lib/server/flash';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = (event) => {
	if (!event.locals.user) throw redirect(303, '/login');
	return { user: event.locals.user, flash: getFlashMessage(event) };
};
