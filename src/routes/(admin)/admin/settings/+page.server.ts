import { fail } from '@sveltejs/kit';
import { getAppSettings, setSignupsEnabled } from '$lib/server/settings';
import { formObject } from '$lib/validation/forms';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	return { settings: await getAppSettings(), timeZone: event.locals.timeZone };
};

export const actions: Actions = {
	signups: async (event) => {
		// The (admin) layout guard has already established who this is.
		const operator = event.locals.user;
		if (!operator) return fail(403, { message: 'Not signed in.' });

		const data = formObject(await event.request.formData());
		// Sent explicitly rather than read-then-flip: two operators with the page
		// open should not be able to toggle each other's change by accident.
		const enabled = data.enabled === 'true';

		await setSignupsEnabled(enabled, operator.email);
		return { success: true };
	}
};
