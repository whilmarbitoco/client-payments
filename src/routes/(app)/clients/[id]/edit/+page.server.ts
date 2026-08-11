import { fail, redirect } from '@sveltejs/kit';
import { clientFormSchema } from '$lib/validation/clients';
import { formObject } from '$lib/validation/forms';
import { getOwnedClient, updateClient } from '$lib/server/clients';
import { requireUser } from '$lib/server/auth-helpers';
import { setFlashMessage } from '$lib/server/flash';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const user = requireUser(event);
	const clientId = event.params.id;
	const client = await getOwnedClient(user.id, clientId);
	if (!client) throw redirect(303, '/clients');
	return { client };
};

export const actions: Actions = {
	update: async (event) => {
		const user = requireUser(event);
		const clientId = event.params.id;
		const result = clientFormSchema.safeParse(formObject(await event.request.formData()));

		if (!result.success) {
			return fail(400, {
				message: result.error.issues[0]?.message ?? 'Please fix the highlighted fields.'
			});
		}

		const row = await updateClient(user.id, clientId, result.data);
		if (!row) return fail(404, { message: 'Client not found.' });

		setFlashMessage(event, 'Client updated.');
		throw redirect(303, `/clients/${clientId}`);
	}
};
