const UNITS = ['B', 'KB', 'MB', 'GB', 'TB'] as const;

/**
 * Formats a byte count for display. Binary units (1024), because that is what
 * object storage and every file manager the operator will cross-check against
 * report.
 */
export function formatBytes(bytes: number): string {
	if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';

	let value = bytes;
	let unit = 0;
	while (value >= 1024 && unit < UNITS.length - 1) {
		value /= 1024;
		unit += 1;
	}

	// Whole bytes never need a decimal; larger units read better with one.
	const decimals = unit === 0 ? 0 : value < 10 ? 1 : 0;
	return `${value.toFixed(decimals)} ${UNITS[unit]}`;
}
