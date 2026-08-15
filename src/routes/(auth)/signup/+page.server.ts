import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = (event) => {
	if (event.locals.user) throw redirect(303, '/dashboard');
	/*
	 * No actions. Accounts are created only by Google, and whether that is
	 * allowed is decided by the create hook in $lib/server/auth — this page
	 * only reflects it. `signupsEnabled` comes from the (auth) layout load.
	 */
	return {};
};
