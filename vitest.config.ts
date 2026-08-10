import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({
	resolve: {
		alias: {
			$lib: fileURLToPath(new URL('./src/lib', import.meta.url)),
			// Server modules read configuration through SvelteKit's env module.
			'$env/dynamic/private': fileURLToPath(
				new URL('./tests/stubs/env-dynamic-private.ts', import.meta.url)
			)
		}
	},
	test: {
		include: ['tests/**/*.test.ts'],
		environment: 'node',
		setupFiles: ['./tests/setup.ts']
	}
});
