import { fail, redirect } from '@sveltejs/kit';
import { clientFormSchema } from '$lib/validation/clients';
import { formObject } from '$lib/validation/forms';
import { createClient } from '$lib/server/clients';
import { requireUser } from '$lib/server/auth-helpers';
import { setFlashMessage } from '$lib/server/flash';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => {
	return {};
};

export const actions: Actions = {
	create: async (event) => {
		const user = requireUser(event);
		const result = clientFormSchema.safeParse(formObject(await event.request.formData()));

		if (!result.success) {
			const issues = result.error.issues;
			return fail(400, {
				message: issues[0]?.message ?? 'Please fix the highlighted fields.'
			});
		}

		const client = await createClient(user.id, result.data);
		setFlashMessage(event, 'Client created.');
		throw redirect(303, `/clients/${client.id}`);
	}
};
