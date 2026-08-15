import { fail, redirect } from '@sveltejs/kit';
import { auth } from '$lib/server/auth';
import { getAppSettings } from '$lib/server/settings';
import { APIError } from 'better-auth/api';
import type { Actions, PageServerLoad } from './$types';

const CLOSED = 'Sign-ups are closed on this instance.';

export const load: PageServerLoad = (event) => {
	if (event.locals.user) throw redirect(303, '/dashboard');
	// signupsEnabled comes from the (auth) layout load.
	return {};
};

export const actions: Actions = {
	signUpEmail: async (event) => {
		/*
		 * Checked here so a closed instance answers with a plain sentence rather
		 * than the generic failure Better Auth returns when the create hook
		 * refuses. The hook is still the thing that makes it true.
		 */
		if (!(await getAppSettings()).signupsEnabled) return fail(403, { message: CLOSED });

		const formData = await event.request.formData();
		const email = formData.get('email')?.toString().trim() ?? '';
		const password = formData.get('password')?.toString() ?? '';
		const name = formData.get('name')?.toString().trim() ?? '';

		if (!email || !password || !name) {
			return fail(400, { message: 'Name, email, and password are required.' });
		}
		if (password.length < 8) {
			return fail(400, { message: 'Password must be at least 8 characters.' });
		}

		try {
			await auth.api.signUpEmail({
				body: { email, password, name, callbackURL: '/dashboard' }
			});
		} catch (error) {
			if (error instanceof APIError) {
				return fail(400, {
					message: 'Unable to create the account. Check the email and try again.'
				});
			}
			return fail(500, { message: 'Unable to create the account. Please try again.' });
		}

		throw redirect(303, '/dashboard');
	}
};
