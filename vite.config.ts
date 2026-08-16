import tailwindcss from '@tailwindcss/vite';
import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [
		tailwindcss(),
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},

			// Deployed as a plain Node server in a container (Dokploy), so the
			// output is a self-contained `build/` started with `node build/index.js`.
			adapter: adapter(),

			/*
			 * Content-Security-Policy. SvelteKit hashes the inline hydration
			 * scripts it emits, so script-src can stay 'self' with no
			 * 'unsafe-inline' — the strong part of the policy.
			 *
			 * Styles are looser by necessity: Svelte sets inline style attributes
			 * at runtime (governed by style-src-attr) and the app loads its fonts
			 * from Google Fonts, so those hosts are allowed explicitly. Everything
			 * else is same-origin, and the app is never framed.
			 */
			csp: {
				mode: 'auto',
				directives: {
					'default-src': ['self'],
					'script-src': ['self'],
					'style-src': ['self', 'unsafe-inline', 'https://fonts.googleapis.com'],
					'style-src-attr': ['unsafe-inline'],
					'font-src': ['self', 'https://fonts.gstatic.com'],
					'img-src': ['self', 'data:'],
					'connect-src': ['self'],
					'form-action': ['self'],
					'frame-ancestors': ['none'],
					'base-uri': ['self'],
					'object-src': ['none']
				}
			},

			typescript: {
				config: (config) => {
					config.include.push('../drizzle.config.ts');
				}
			}
		})
	]
});
