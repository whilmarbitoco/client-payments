import { redirect } from '@sveltejs/kit';
import type { RequestEvent } from '@sveltejs/kit';

/**
 * Returns the authenticated user for a request, redirecting to the login page
 * when absent. Page/action handlers inside the `(app)` group rely on this
 * because `event.locals.user` is optional at the type level even though the
 * layout already guards the route.
 */
export function requireUser(event: RequestEvent) {
	if (!event.locals.user) throw redirect(303, '/login');
	return event.locals.user;
}
