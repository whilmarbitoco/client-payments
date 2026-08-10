/**
 * Date helpers. All date-only values are stored and compared as `YYYY-MM-DD`
 * strings. Parsing always uses UTC so timezone shifts cannot change the day.
 */

/** Difference in whole days between two `YYYY-MM-DD` dates (b - a). */
export function daysBetween(a: string, b: string): number {
	const ms = Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`);
	return Math.round(ms / 86_400_000);
}

export function isBefore(a: string, b: string): boolean {
	return a < b;
}

export function isAfter(a: string, b: string): boolean {
	return a > b;
}

export function isSame(a: string, b: string): boolean {
	return a === b;
}

/** Adds whole days to a `YYYY-MM-DD` date. */
export function addDays(date: string, days: number): string {
	const d = new Date(`${date}T00:00:00Z`);
	d.setUTCDate(d.getUTCDate() + days);
	return toDateString(d);
}

function toDateString(d: Date): string {
	return d.toISOString().slice(0, 10);
}

/** Returns today's `YYYY-MM-DD` in the given IANA timezone. */
export function todayString(now: Date, timeZone: string): string {
	const parts = new Intl.DateTimeFormat('en-CA', {
		timeZone,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit'
	}).formatToParts(now);
	const map: Record<string, string> = {};
	for (const p of parts) map[p.type] = p.value;
	return `${map.year}-${map.month}-${map.day}`;
}

/** Formats a `YYYY-MM-DD` date as e.g. "July 26, 2026". */
export function formatDate(date: string | null | undefined): string {
	if (!date) return '—';
	const d = new Date(`${date}T00:00:00Z`);
	return d.toLocaleDateString('en-US', {
		timeZone: 'UTC',
		month: 'long',
		day: 'numeric',
		year: 'numeric'
	});
}

/** Formats an ISO timestamp as e.g. "July 26, 2026, 2:10 PM" in the app timezone. */
export function formatDateTime(iso: Date | string | null | undefined, timeZone: string): string {
	if (!iso) return '—';
	const d = typeof iso === 'string' ? new Date(iso) : iso;
	return d.toLocaleString('en-US', {
		timeZone,
		month: 'long',
		day: 'numeric',
		year: 'numeric',
		hour: 'numeric',
		minute: '2-digit'
	});
}
