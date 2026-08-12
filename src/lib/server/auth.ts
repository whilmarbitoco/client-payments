import { env } from '$env/dynamic/private';
import { betterAuth } from 'better-auth/minimal';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { sveltekitCookies } from 'better-auth/svelte-kit';
import { getRequestEvent } from '$app/server';
import { db } from '$lib/server/db';

function createAuth() {
	const googleClientId = env.GOOGLE_CLIENT_ID;
	const googleClientSecret = env.GOOGLE_CLIENT_SECRET;

	return betterAuth({
		baseURL: env.ORIGIN,
		secret: env.BETTER_AUTH_SECRET,
		database: drizzleAdapter(db, { provider: 'pg' }),
		emailAndPassword: { enabled: true },
		account: {
			accountLinking: {
				enabled: true,
				disableImplicitLinking: false,
				trustedProviders: ['google']
			}
		},
		...(googleClientId && googleClientSecret
			? {
					socialProviders: {
						google: {
							clientId: googleClientId,
							clientSecret: googleClientSecret
						}
					}
				}
			: {}),
		plugins: [
			sveltekitCookies(getRequestEvent) // make sure this is the last plugin in the array
		]
	});
}

// Inferred from the call itself: `ReturnType<typeof betterAuth>` widens to the
// generic options type and loses this configuration's shape.
type Auth = ReturnType<typeof createAuth>;

let instance: Auth | null = null;

function getAuth(): Auth {
	if (!instance) instance = createAuth();
	return instance;
}

/**
 * The auth instance, built the first time it is used.
 *
 * Better Auth refuses to start without a real secret, and SvelteKit imports
 * every server module while analysing routes at build time. Constructing lazily
 * keeps `npm run build` free of runtime configuration, so the production image
 * can be built without secrets and given them when it boots.
 */
export const auth = new Proxy({} as Auth, {
	get(_target, property) {
		const created = getAuth();
		const value = created[property as keyof Auth];
		return typeof value === 'function' ? value.bind(created) : value;
	}
});
