import { fail, redirect } from '@sveltejs/kit';
import { getClientWithProjects, getRecentActivity, setClientStatus } from '$lib/server/clients';
import { requireUser } from '$lib/server/auth-helpers';
import { setFlashMessage } from '$lib/server/flash';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const user = requireUser(event);
	const clientId = event.params.id;
	const data = await getClientWithProjects(user.id, clientId);
	if (!data) throw redirect(303, '/clients');

	const recentActivity = (await getRecentActivity(user.id, clientId, 6)) ?? [];

	return { ...data, recentActivity, timeZone: event.locals.timeZone };
};

export const actions: Actions = {
	archive: async (event) => {
		const user = requireUser(event);
		const clientId = event.params.id;
		const row = await setClientStatus(user.id, clientId, 'ARCHIVED');
		if (!row) return fail(404, { message: 'Client not found.' });
		setFlashMessage(event, 'Client archived.');
		throw redirect(303, `/clients/${clientId}`);
	},
	restore: async (event) => {
		const user = requireUser(event);
		const clientId = event.params.id;
		const row = await setClientStatus(user.id, clientId, 'ACTIVE');
		if (!row) return fail(404, { message: 'Client not found.' });
		setFlashMessage(event, 'Client restored.');
		throw redirect(303, `/clients/${clientId}`);
	}
};
