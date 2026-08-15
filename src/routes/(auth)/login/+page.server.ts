import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = (event) => {
	if (event.locals.user) throw redirect(303, '/dashboard');
	// No actions: sign-in happens entirely through Google, client-side.
	return {};
};
