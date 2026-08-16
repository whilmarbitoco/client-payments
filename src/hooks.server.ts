import type { Handle } from '@sveltejs/kit';
import { sequence } from '@sveltejs/kit/hooks';
import { building } from '$app/environment';
import { auth } from '$lib/server/auth';
import { svelteKitHandler } from 'better-auth/svelte-kit';
import { appTimeZone } from '$lib/server/time';
import { revokeSuspendedSessions } from '$lib/server/suspension';
import {
	RULES,
	isTokenLockedOut,
	limit,
	recordTokenMiss,
	type RateResult
} from '$lib/server/rate-limit';
import { applySecurityHeaders } from '$lib/server/security-headers';

/** A uniform 429 with the Retry-After the limiter computed. */
function tooMany(result: RateResult): Response {
	return new Response('Too many requests. Slow down and try again shortly.', {
		status: 429,
		headers: {
			'retry-after': String(Math.max(1, result.retryAfter)),
			'content-type': 'text/plain'
		}
	});
}

/**
 * Rejects abusive traffic before it reaches auth, the database, or any handler.
 *
 * Runs first and cheaply. Each request is sorted into one endpoint class and
 * measured against that class's per-IP and global windows; the global window is
 * what catches a proxy-rotating flood, where every request wears a different IP.
 */
const handleRateLimit: Handle = async ({ event, resolve }) => {
	const { pathname } = event.url;
	// Behind Dokploy this resolves the forwarded client address (ADDRESS_HEADER).
	const ip = event.getClientAddress();

	if (pathname.startsWith('/api/auth')) {
		const result = limit('auth', ip, RULES.auth);
		if (!result.allowed) return tooMany(result);
	} else if (pathname.startsWith('/p/')) {
		// A single address that has been guessing tokens is refused outright.
		if (isTokenLockedOut(ip)) return tooMany({ allowed: false, retryAfter: 60 });
		const result = limit('share', ip, RULES.share);
		if (!result.allowed) return tooMany(result);

		const response = await resolve(event);
		// A 404 here is a token that did not resolve — a miss worth counting.
		if (response.status === 404) recordTokenMiss(ip);
		return response;
	} else if (pathname.startsWith('/files/')) {
		const result = limit('download', ip, RULES.download);
		if (!result.allowed) return tooMany(result);
	} else if (event.request.method === 'POST') {
		// Every form action. The mutating, expensive requests.
		const result = limit('write', ip, RULES.write);
		if (!result.allowed) return tooMany(result);
	}

	return resolve(event);
};

/** Adds hardening headers to every response, including the 429s above. */
const handleSecurity: Handle = async ({ event, resolve }) => {
	const response = await resolve(event);
	applySecurityHeaders(response.headers, event.url.protocol === 'https:');
	return response;
};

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

// Headers outermost so they land on rejected requests too; the limiter next, so
// abuse is turned away before auth or the database is ever touched.
export const handle: Handle = sequence(handleSecurity, handleRateLimit, handleBetterAuth);
