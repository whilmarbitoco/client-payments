import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = (event) => {
	throw redirect(303, event.locals.user ? '/dashboard' : '/login');
};
