import { redirect } from '@sveltejs/kit';
import { getFlashMessage } from '$lib/server/flash';
import { isAdminEmail } from '$lib/server/admin';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = (event) => {
	if (!event.locals.user) {
		throw redirect(303, event.locals.suspended ? '/login?suspended=1' : '/login');
	}
	return {
		user: event.locals.user,
		flash: getFlashMessage(event),
		// Only decides whether the nav shows the link. The console guards itself.
		isAdmin: isAdminEmail(event.locals.user.email)
	};
};
