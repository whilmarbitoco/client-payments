/**
 * Stands in for SvelteKit's `$env/dynamic/private` when server modules are
 * exercised directly from Vitest, outside a running SvelteKit app.
 */
export const env = process.env as Record<string, string | undefined>;
