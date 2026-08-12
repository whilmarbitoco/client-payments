/**
 * Builds a list URL from the current query string plus a set of overrides.
 *
 * Merges from the live `URLSearchParams` rather than from a page's own filter
 * object, so a parameter the page does not know about is carried through
 * instead of being silently dropped. An empty override removes its key, which
 * is how filter chips clear themselves and how `page` resets to 1 — every list
 * loader falls back to page 1 when the parameter is absent.
 */
export function buildQueryUrl(
	pathname: string,
	current: URLSearchParams,
	overrides: Record<string, string> = {}
): string {
	const params = new URLSearchParams(current);

	for (const [key, value] of Object.entries(overrides)) {
		if (value) params.set(key, value);
		else params.delete(key);
	}

	const query = params.toString();
	return query ? `${pathname}?${query}` : pathname;
}

/** Counts the filters that are actually set, for the "3 active" badge. */
export function activeFilterCount(values: Record<string, string>, keys: string[]): number {
	return keys.filter((key) => values[key]).length;
}
