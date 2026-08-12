/**
 * Product identity, in one place.
 *
 * The name was previously hardcoded across seventeen files in three different
 * spellings, which made renaming it a find-and-replace that silently missed two
 * of them.
 */
export const APP_NAME = 'PayMe';

/** Builds a page title: `titleFor('Clients')` -> `Clients — PayMe`. */
export function titleFor(page: string): string {
	return `${page} — ${APP_NAME}`;
}
