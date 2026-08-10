/** Formats an integer number of centavos as a PHP currency string. */
export function formatMoney(cents: number): string {
	const sign = cents < 0 ? '-' : '';
	const abs = Math.abs(cents);
	const pesos = Math.floor(abs / 100);
	const centavos = String(abs % 100).padStart(2, '0');
	return `${sign}₱${pesos.toLocaleString('en-US')}.${centavos}`;
}

/** Formats an integer number of centavos compactly, e.g. ₱125k. */
export function formatMoneyCompact(cents: number): string {
	const sign = cents < 0 ? '-' : '';
	const abs = Math.abs(cents);
	const pesos = abs / 100;
	if (pesos >= 1_000_000) return `${sign}₱${(pesos / 1_000_000).toFixed(1)}M`;
	if (pesos >= 1_000) return `${sign}₱${(pesos / 1_000).toFixed(1)}k`;
	return formatMoney(cents);
}

/** Formats a basis-point value as a percentage, e.g. 200 -> "2.00%". */
export function formatBps(bps: number): string {
	return `${(bps / 100).toFixed(2)}%`;
}

/** Formats a rate as a percentage with 2 decimals, e.g. 60.39 -> "60.39%". */
export function formatPercent(value: number): string {
	return `${value.toFixed(2)}%`;
}

/**
 * Parses a user-supplied peso amount (e.g. "30,000", "₱25,000.50", "12500") into
 * an integer number of centavos. Returns null when the input is not a valid amount.
 */
export function parseMoneyToCents(input: string): number | null {
	const cleaned = input.replace(/[₱,;\s]/g, '').trim();
	if (!cleaned) return null;
	const value = Number(cleaned);
	if (!Number.isFinite(value)) return null;
	return Math.round(value * 100);
}

/** Parses a percentage input (e.g. "2" or "2.5") into basis points. */
export function parsePercentToBps(input: string): number | null {
	const cleaned = input.replace(/%/g, '').trim();
	if (!cleaned) return null;
	const value = Number(cleaned);
	if (!Number.isFinite(value)) return null;
	return Math.round(value * 100);
}
