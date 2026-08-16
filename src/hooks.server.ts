import type { Handle } from '@sveltejs/kit';
import type { RequestEvent } from '@sveltejs/kit';
import { sequence } from '@sveltejs/kit/hooks';
import { building } from '$app/environment';
import { env } from '$env/dynamic/private';
import { auth } from '$lib/server/auth';
import { svelteKitHandler } from 'better-auth/svelte-kit';
import { appTimeZone } from '$lib/server/time';
import { revokeSuspendedSessions } from '$lib/server/suspension';
import {
	RULES,
	clientIpFromHeader,
	isTokenLockedOut,
	limit,
	recordTokenMiss,
	type RateResult
} from '$lib/server/rate-limit';
import { applySecurityHeaders } from '$lib/server/security-headers';

/**
 * The address to key rate limiting on.
 *
 * When the operator has named a trusted client-IP header (a CDN in front of
 * Dokploy's Traefik sets one), that wins. Otherwise the forwarded address
 * Traefik rewrites onto every request — the correct value for the default
 * single-proxy deploy. `getClientAddress()` throws when `ADDRESS_HEADER` is set
 * but the header is absent, which is exactly the internal health check, so it
 * is caught and degraded to a shared bucket rather than a 500.
 */
function clientIp(event: RequestEvent): string {
	const fromHeader = clientIpFromHeader(
		(name) => event.request.headers.get(name),
		env.CLIENT_IP_HEADER
	);
	if (fromHeader) return fromHeader;
	try {
		return event.getClientAddress();
	} catch {
		return 'unknown';
	}
}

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

	// The container's own health check hits this from inside, never through the
	// proxy, so it carries no forwarded address — and it needs no limiting.
	if (pathname === '/healthz') return resolve(event);

	const ip = clientIp(event);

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
