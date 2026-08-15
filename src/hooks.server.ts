import type { Handle } from '@sveltejs/kit';
import { building } from '$app/environment';
import { auth } from '$lib/server/auth';
import { svelteKitHandler } from 'better-auth/svelte-kit';
import { appTimeZone } from '$lib/server/time';
import { revokeSuspendedSessions } from '$lib/server/suspension';

const handleBetterAuth: Handle = async ({ event, resolve }) => {
	event.locals.timeZone = appTimeZone();
	const session = await auth.api.getSession({ headers: event.request.headers });

	if (session) {
		/*
		 * The single place suspension is enforced. Checking here rather than in
		 * the sign-in flow covers sessions that were already open when the
		 * operator suspended the account, and keeps the rule in one testable
		 * spot. A suspended user can still complete a sign-in and be handed a
		 * session — this destroys it on the very next request.
		 */
		const suspended = await revokeSuspendedSessions(session.user.id);
		if (suspended) {
			event.locals.suspended = true;
		} else {
			event.locals.session = session.session;
			event.locals.user = session.user;
		}
	}

	return svelteKitHandler({ event, resolve, auth, building });
};

export const handle: Handle = handleBetterAuth;
