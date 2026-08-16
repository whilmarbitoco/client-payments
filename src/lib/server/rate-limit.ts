import { env } from '$env/dynamic/private';

/**
 * In-memory fixed-window rate limiting.
 *
 * Two shapes, because a real attacker uses both. A per-IP window stops one
 * source hammering an endpoint. A *global* window — one counter for an endpoint
 * across every source — is the backstop against a distributed flood: the script
 * that rotates through a hundred free proxies gives every request a fresh IP, so
 * per-IP limits never trip, but the global ceiling does. Neither absorbs a
 * genuinely volumetric DDoS; that is an edge/CDN concern. This keeps a single
 * abusive client, or a moderate proxy-rotating flood, from reaching the database
 * and the expensive work behind it.
 *
 * Memory, not the database, on purpose: a limiter that writes a row per request
 * hands an attacker the very amplification it is meant to prevent. The cost is
 * that counts are per-process and reset on restart, which is acceptable — the
 * window is a minute, and a Dokploy deploy runs a single app container.
 */

/**
 * Picks the client IP from a configured trusted header, if one is set.
 *
 * Returns null when no header is configured or it is absent, so the caller
 * falls back to the proxy's forwarded address. Only used when the operator has
 * named a header a trusted upstream (a CDN) sets — otherwise nothing here runs,
 * and a client cannot spoof its way to a fresh rate-limit bucket.
 */
export function clientIpFromHeader(
	get: (name: string) => string | null,
	headerName: string | undefined
): string | null {
	if (!headerName) return null;
	const raw = get(headerName);
	if (!raw) return null;
	// A forwarded list is "client, proxy1, proxy2" — the client comes first.
	return raw.split(',')[0]?.trim() || null;
}

export interface RateRule {
	/** Window length in seconds. */
	readonly windowSeconds: number;
	/** Requests allowed within the window. */
	readonly max: number;
}

/** Reads a positive integer override, or falls back to the protective default. */
function envInt(name: string, fallback: number): number {
	const raw = env[name];
	if (!raw) return fallback;
	const parsed = Number.parseInt(raw, 10);
	return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

/**
 * Protective defaults: generous enough that no real person notices, tight
 * enough to stop scripted abuse. Each is overridable by an env var so the
 * numbers can be tuned on a live instance without a code change.
 */
export const RULES = {
	/** Anything under /api/auth — sign-in, the Google callback, session reads. */
	auth: {
		perIp: { windowSeconds: 60, max: envInt('RL_AUTH_IP_MAX', 20) },
		global: { windowSeconds: 60, max: envInt('RL_AUTH_GLOBAL_MAX', 400) }
	},
	/** Public share links, /p/{token}. The only unauthenticated page surface. */
	share: {
		perIp: { windowSeconds: 60, max: envInt('RL_SHARE_IP_MAX', 30) },
		global: { windowSeconds: 60, max: envInt('RL_SHARE_GLOBAL_MAX', 600) }
	},
	/** Every form action (POST). Writes are the expensive, mutating requests. */
	write: {
		perIp: { windowSeconds: 60, max: envInt('RL_WRITE_IP_MAX', 100) },
		global: { windowSeconds: 60, max: envInt('RL_WRITE_GLOBAL_MAX', 1000) }
	},
	/** Authenticated file downloads, /files/{id}. */
	download: {
		perIp: { windowSeconds: 60, max: envInt('RL_DOWNLOAD_IP_MAX', 60) },
		global: { windowSeconds: 60, max: envInt('RL_DOWNLOAD_GLOBAL_MAX', 600) }
	}
} as const;

/**
 * After this many misses (a 404 for an unknown token) from one address inside
 * the window, that address is refused entirely for the cooldown. Tokens are
 * long random strings, so this is defence in depth against single-source
 * guessing; the global share ceiling covers the distributed case.
 */
export const TOKEN_LOCKOUT = {
	maxMisses: envInt('RL_TOKEN_MISS_MAX', 20),
	windowSeconds: 60,
	cooldownSeconds: envInt('RL_TOKEN_COOLDOWN', 600)
} as const;

interface Window {
	count: number;
	resetAt: number;
}

const windows = new Map<string, Window>();
const lockouts = new Map<string, number>(); // ip -> unix ms the lockout ends
const misses = new Map<string, Window>();

// Opportunistic sweep so a long-running process does not accumulate dead keys.
let sinceSweep = 0;
function maybeSweep(now: number) {
	if (++sinceSweep < 5000) return;
	sinceSweep = 0;
	for (const [key, w] of windows) if (now >= w.resetAt) windows.delete(key);
	for (const [key, w] of misses) if (now >= w.resetAt) misses.delete(key);
	for (const [ip, until] of lockouts) if (now >= until) lockouts.delete(ip);
}

export interface RateResult {
	allowed: boolean;
	/** Seconds until the caller may retry, when blocked. */
	retryAfter: number;
}

/**
 * Counts one request against a window and says whether it is allowed. `now` is
 * injectable so the behaviour is testable without waiting on the clock.
 */
export function hit(key: string, rule: RateRule, now: number = Date.now()): RateResult {
	maybeSweep(now);
	const existing = windows.get(key);
	if (!existing || now >= existing.resetAt) {
		windows.set(key, { count: 1, resetAt: now + rule.windowSeconds * 1000 });
		return { allowed: true, retryAfter: 0 };
	}
	if (existing.count >= rule.max) {
		return { allowed: false, retryAfter: Math.ceil((existing.resetAt - now) / 1000) };
	}
	existing.count += 1;
	return { allowed: true, retryAfter: 0 };
}

/**
 * Applies a rule's per-IP and global windows together. Blocked if either trips,
 * reporting the longer wait. `bucket` names the endpoint class; `ip` scopes the
 * per-IP half.
 */
export function limit(
	bucket: string,
	ip: string,
	rule: { perIp: RateRule; global: RateRule },
	now: number = Date.now()
): RateResult {
	const perIp = hit(`${bucket}:ip:${ip}`, rule.perIp, now);
	const global = hit(`${bucket}:global`, rule.global, now);
	if (perIp.allowed && global.allowed) return { allowed: true, retryAfter: 0 };
	return { allowed: false, retryAfter: Math.max(perIp.retryAfter, global.retryAfter) };
}

/** True while an address is locked out of share links for guessing tokens. */
export function isTokenLockedOut(ip: string, now: number = Date.now()): boolean {
	const until = lockouts.get(ip);
	if (until === undefined) return false;
	if (now >= until) {
		lockouts.delete(ip);
		return false;
	}
	return true;
}

/**
 * Records a bad token attempt from an address, and arms the lockout once the
 * miss threshold is crossed. Called only when a token actually fails to resolve.
 */
export function recordTokenMiss(ip: string, now: number = Date.now()): void {
	const key = `miss:${ip}`;
	const existing = misses.get(key);
	if (!existing || now >= existing.resetAt) {
		misses.set(key, { count: 1, resetAt: now + TOKEN_LOCKOUT.windowSeconds * 1000 });
		return;
	}
	existing.count += 1;
	if (existing.count >= TOKEN_LOCKOUT.maxMisses) {
		lockouts.set(ip, now + TOKEN_LOCKOUT.cooldownSeconds * 1000);
		misses.delete(key);
	}
}

/** Test seam: clears all in-memory state. */
export function __resetRateLimitState(): void {
	windows.clear();
	lockouts.clear();
	misses.clear();
	sinceSweep = 0;
}
