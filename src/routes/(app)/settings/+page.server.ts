import { env } from '$env/dynamic/private';
import { requireUser } from '$lib/server/auth-helpers';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = (event) => {
	const user = requireUser(event);
	return {
		account: { name: user.name, email: user.email },
		app: {
			timeZone: event.locals.timeZone,
			publicOrigin: env.PUBLIC_ORIGIN || env.ORIGIN || event.url.origin,
			currency: 'PHP (₱)'
		}
	};
};
