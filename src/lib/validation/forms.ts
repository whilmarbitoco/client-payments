/** Helpers for reading SvelteKit form submissions before validation. */

/** Collapses a FormData into a plain string record (last value wins). */
export function formObject(data: FormData): Record<string, string> {
	const result: Record<string, string> = {};
	for (const [key, value] of data.entries()) {
		if (typeof value === 'string') result[key] = value;
	}
	return result;
}

export interface FormRowOptions {
	/**
	 * Keys backed by a `<select>` or a pre-filled numeric input. Those controls
	 * always submit a value, even for a row the user never touched, so they can
	 * never be what makes a row significant. Without this the untouched line-item
	 * row every project form starts with would fail validation with
	 * "Item name is required." before the user has typed anything.
	 */
	ignore?: readonly string[];
}

/**
 * Zips repeated form fields into row objects. `fields` maps the output key to
 * the form field name, e.g. `{ name: 'itemName', quantity: 'itemQuantity' }`.
 * A row is dropped when every field the user actually types into is blank, so
 * untouched rows in the dynamic editors are ignored rather than rejected.
 */
export function formRows(
	data: FormData,
	fields: Record<string, string>,
	options: FormRowOptions = {}
): Record<string, string>[] {
	const ignore = new Set(options.ignore ?? []);
	const columns = Object.entries(fields).map(
		([key, field]) =>
			[key, data.getAll(field).map((v) => (typeof v === 'string' ? v : ''))] as const
	);
	const length = columns.reduce((max, [, values]) => Math.max(max, values.length), 0);

	const rows: Record<string, string>[] = [];
	for (let i = 0; i < length; i += 1) {
		const row: Record<string, string> = {};
		for (const [key, values] of columns) row[key] = (values[i] ?? '').trim();
		const significant = Object.entries(row).some(([key, v]) => v !== '' && !ignore.has(key));
		if (significant) rows.push(row);
	}
	return rows;
}
