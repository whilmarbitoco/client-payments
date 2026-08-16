import { afterEach, describe, expect, it } from 'vitest';
import {
	TOKEN_LOCKOUT,
	__resetRateLimitState,
	clientIpFromHeader,
	hit,
	isTokenLockedOut,
	limit,
	recordTokenMiss
} from '$lib/server/rate-limit';

/**
 * The limiter is pure and clock-injectable, so every case is exact — no waiting
 * on real time. `now` is passed explicitly throughout.
 */

afterEach(() => __resetRateLimitState());

const rule = { windowSeconds: 60, max: 3 };

describe('hit', () => {
	it('allows up to the max, then blocks within the window', () => {
		expect(hit('k', rule, 0).allowed).toBe(true);
		expect(hit('k', rule, 0).allowed).toBe(true);
		expect(hit('k', rule, 0).allowed).toBe(true);
		const blocked = hit('k', rule, 0);
		expect(blocked.allowed).toBe(false);
		expect(blocked.retryAfter).toBe(60);
	});

	it('reports a shrinking retry-after as the window elapses', () => {
		for (let i = 0; i < 3; i++) hit('k', rule, 0);
		expect(hit('k', rule, 30_000).retryAfter).toBe(30);
	});

	it('resets once the window has passed', () => {
		for (let i = 0; i < 3; i++) hit('k', rule, 0);
		expect(hit('k', rule, 60_000).allowed).toBe(true);
	});

	it('keeps separate keys independent', () => {
		for (let i = 0; i < 3; i++) hit('a', rule, 0);
		expect(hit('a', rule, 0).allowed).toBe(false);
		expect(hit('b', rule, 0).allowed).toBe(true);
	});
});

describe('limit', () => {
	const combined = { perIp: { windowSeconds: 60, max: 5 }, global: { windowSeconds: 60, max: 3 } };

	it('blocks when the global window trips even though each IP is under its own', () => {
		// Three different addresses, one request each — the proxy-rotation shape.
		expect(limit('share', '1.1.1.1', combined, 0).allowed).toBe(true);
		expect(limit('share', '2.2.2.2', combined, 0).allowed).toBe(true);
		expect(limit('share', '3.3.3.3', combined, 0).allowed).toBe(true);
		// A fourth fresh address is still refused: the global ceiling caught it.
		expect(limit('share', '4.4.4.4', combined, 0).allowed).toBe(false);
	});

	it('blocks a single hammering IP before the global ceiling', () => {
		const strict = {
			perIp: { windowSeconds: 60, max: 2 },
			global: { windowSeconds: 60, max: 100 }
		};
		expect(limit('write', '9.9.9.9', strict, 0).allowed).toBe(true);
		expect(limit('write', '9.9.9.9', strict, 0).allowed).toBe(true);
		expect(limit('write', '9.9.9.9', strict, 0).allowed).toBe(false);
	});

	it('does not let one endpoint class spend another class budget', () => {
		const strict = { perIp: { windowSeconds: 60, max: 1 }, global: { windowSeconds: 60, max: 1 } };
		expect(limit('auth', '1.1.1.1', strict, 0).allowed).toBe(true);
		expect(limit('share', '1.1.1.1', strict, 0).allowed).toBe(true);
	});
});

describe('clientIpFromHeader', () => {
	const headers = (map: Record<string, string>) => (name: string) => map[name] ?? null;

	it('returns null when no header is configured', () => {
		expect(clientIpFromHeader(headers({ 'cf-connecting-ip': '5.6.7.8' }), undefined)).toBeNull();
	});

	it('returns null when the configured header is absent', () => {
		expect(clientIpFromHeader(headers({}), 'cf-connecting-ip')).toBeNull();
	});

	it('reads a single address', () => {
		expect(clientIpFromHeader(headers({ 'cf-connecting-ip': '5.6.7.8' }), 'cf-connecting-ip')).toBe(
			'5.6.7.8'
		);
	});

	it('takes the client — the first entry — from a forwarded list', () => {
		expect(
			clientIpFromHeader(
				headers({ 'x-forwarded-for': '1.2.3.4, 10.0.0.1, 10.0.0.2' }),
				'x-forwarded-for'
			)
		).toBe('1.2.3.4');
	});

	it('returns null for a present-but-empty header', () => {
		expect(clientIpFromHeader(headers({ 'x-real-ip': '  ' }), 'x-real-ip')).toBeNull();
	});
});

describe('token lockout', () => {
	it('locks an address out after enough misses, then lets it back after the cooldown', () => {
		const ip = '5.5.5.5';
		for (let i = 0; i < TOKEN_LOCKOUT.maxMisses; i++) {
			expect(isTokenLockedOut(ip, 0)).toBe(false);
			recordTokenMiss(ip, 0);
		}
		expect(isTokenLockedOut(ip, 0)).toBe(true);

		const stillLocked = TOKEN_LOCKOUT.cooldownSeconds * 1000 - 1;
		expect(isTokenLockedOut(ip, stillLocked)).toBe(true);
		expect(isTokenLockedOut(ip, TOKEN_LOCKOUT.cooldownSeconds * 1000)).toBe(false);
	});

	it('forgets stale misses once their window passes', () => {
		const ip = '6.6.6.6';
		// One short of the threshold, then let the miss window lapse.
		for (let i = 0; i < TOKEN_LOCKOUT.maxMisses - 1; i++) recordTokenMiss(ip, 0);
		recordTokenMiss(ip, TOKEN_LOCKOUT.windowSeconds * 1000);
		expect(isTokenLockedOut(ip, TOKEN_LOCKOUT.windowSeconds * 1000)).toBe(false);
	});

	it('leaves an address that never misses alone', () => {
		expect(isTokenLockedOut('7.7.7.7', 0)).toBe(false);
	});
});
