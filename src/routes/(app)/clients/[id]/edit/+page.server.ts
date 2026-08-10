import { fail, redirect } from '@sveltejs/kit';
import { and, eq } from 'drizzle-orm';
import { clientFormSchema } from '$lib/validation/clients';
import { updateClient } from '$lib/server/clients';
import { requireUser } from '$lib/server/auth-helpers';
import { setFlashMessage } from '$lib/server/flash';
import { db } from '$lib/server/db';
import { clients } from '$lib/server/db/schema';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const user = requireUser(event);
	const clientId = event.params.id;
	const client = await db.query.clients.findFirst({
		where: (c) => and(eq(c.id, clientId), eq(c.userId, user.id))
	});
	if (!client) throw redirect(303, '/clients');
	return { client };
};

export const actions: Actions = {
	update: async (event) => {
		const user = requireUser(event);
		const clientId = event.params.id;
		const formData = await event.request.formData();
		const result = clientFormSchema.safeParse({
			name: formData.get('name'),
			company: formData.get('company'),
			email: formData.get('email'),
			phone: formData.get('phone'),
			address: formData.get('address'),
			notes: formData.get('notes')
		});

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
