/**
 * Server-side entry point for the financial calculation layer.
 *
 * The implementation lives in `$lib/finance` so the identical pure functions can
 * also drive the live totals preview in the project editor. The server remains
 * authoritative: nothing computed in the browser is ever persisted.
 */
export * from '$lib/finance';
