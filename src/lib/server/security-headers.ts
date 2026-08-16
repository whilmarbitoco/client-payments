/**
 * Response headers that harden every page and API response.
 *
 * These are the cheap, high-value defences: they cost nothing to serve and
 * close whole classes of attack — clickjacking, MIME sniffing, referrer
 * leakage, and the amplification an injected script would otherwise get.
 *
 * The Content-Security-Policy is deliberately not here. SvelteKit hashes the
 * inline hydration scripts it emits and manages the CSP itself through the
 * `csp` config, so setting one by hand would either fight that or force
 * `unsafe-inline`. This module owns everything else.
 */
export const SECURITY_HEADERS: Record<string, string> = {
	// The app is never meant to be framed. Blocks clickjacking outright.
	'X-Frame-Options': 'DENY',
	// Stop the browser second-guessing declared content types.
	'X-Content-Type-Options': 'nosniff',
	// Share links carry a token in the path; never leak it in a Referer header.
	'Referrer-Policy': 'strict-origin-when-cross-origin',
	// This app asks for none of these; deny them so injected code cannot either.
	'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
	'X-DNS-Prefetch-Control': 'off'
};

/**
 * HSTS is separate because it must only be sent over HTTPS — promising it on a
 * plain-HTTP dev server would be a lie a browser remembers. Two years, with
 * subdomains and preload, once the connection is already secure.
 */
export const HSTS_HEADER = 'max-age=63072000; includeSubDomains; preload';

/** Applies the static headers, and HSTS only when the request arrived over TLS. */
export function applySecurityHeaders(headers: Headers, isSecure: boolean): void {
	for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
		if (!headers.has(name)) headers.set(name, value);
	}
	if (isSecure && !headers.has('Strict-Transport-Security')) {
		headers.set('Strict-Transport-Security', HSTS_HEADER);
	}
}
