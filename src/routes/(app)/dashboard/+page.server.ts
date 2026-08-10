import { getDashboard } from '$lib/server/dashboard';
import { requireUser } from '$lib/server/auth-helpers';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const user = requireUser(event);
	const dashboard = await getDashboard(user.id);
	return { dashboard, timeZone: event.locals.timeZone };
};
