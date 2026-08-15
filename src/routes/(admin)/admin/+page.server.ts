import { getInstanceOverview } from '$lib/server/admin';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	return {
		overview: await getInstanceOverview(),
		timeZone: event.locals.timeZone
	};
};
