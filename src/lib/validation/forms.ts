/** Helpers for reading SvelteKit form submissions before validation. */

/** Collapses a FormData into a plain string record (last value wins). */
export function formObject(data: FormData): Record<string, string> {
	const result: Record<string, string> = {};
	for (const [key, value] of data.entries()) {
		if (typeof value === 'string') result[key] = value;
	}
	return result;
}

/**
 * Zips repeated form fields into row objects. `fields` maps the output key to
 * the form field name, e.g. `{ name: 'itemName', quantity: 'itemQuantity' }`.
 * Rows where every value is blank are dropped so trailing empty inputs in the
 * dynamic editors are ignored.
 */
export function formRows(data: FormData, fields: Record<string, string>): Record<string, string>[] {
	const columns = Object.entries(fields).map(
		([key, field]) =>
			[key, data.getAll(field).map((v) => (typeof v === 'string' ? v : ''))] as const
	);
	const length = columns.reduce((max, [, values]) => Math.max(max, values.length), 0);

	const rows: Record<string, string>[] = [];
	for (let i = 0; i < length; i += 1) {
		const row: Record<string, string> = {};
		for (const [key, values] of columns) row[key] = (values[i] ?? '').trim();
		if (Object.values(row).some((v) => v !== '')) rows.push(row);
	}
	return rows;
}
