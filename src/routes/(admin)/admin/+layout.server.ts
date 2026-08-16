import { error, redirect } from '@sveltejs/kit';
import { isAdminEmail } from '$lib/server/admin';
import { getFlashMessage } from '$lib/server/flash';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = (event) => {
	if (!event.locals.user) throw redirect(303, '/login');

	/*
	 * 404 rather than 403: a signed-in account that is not the operator should
	 * not learn the console exists.
	 */
	if (!isAdminEmail(event.locals.user.email)) throw error(404, 'Not found');

	return { user: event.locals.user, flash: getFlashMessage(event) };
};
