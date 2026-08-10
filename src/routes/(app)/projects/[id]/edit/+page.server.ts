import { error, fail, redirect } from '@sveltejs/kit';
import { listClientOptions } from '$lib/server/clients';
import { getProjectDetail, updateProject } from '$lib/server/projects';
import { requireUser } from '$lib/server/auth-helpers';
import { setFlashMessage } from '$lib/server/flash';
import { fieldErrors, firstError } from '$lib/validation/common';
import { formObject } from '$lib/validation/forms';
import { projectFormSchema } from '$lib/validation/projects';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const user = requireUser(event);
	const detail = await getProjectDetail(user.id, event.params.id, event.url.origin);
	if (!detail) throw error(404, 'Project not found');

	const [clients] = await Promise.all([listClientOptions(user.id)]);

	return {
		clients,
		project: {
			id: detail.project.id,
			clientId: detail.project.clientId,
			name: detail.project.name,
			description: detail.project.description ?? '',
			notes: detail.project.notes ?? '',
			startDate: detail.project.startDate ?? '',
			agreedDeliveryDate: detail.project.agreedDeliveryDate ?? '',
			actualCompletionDate: detail.project.actualCompletionDate ?? '',
			status: detail.project.status
		}
	};
};

export const actions: Actions = {
	update: async (event) => {
		const user = requireUser(event);
		const parsed = projectFormSchema.safeParse(formObject(await event.request.formData()));
		if (!parsed.success) {
			return fail(400, { errors: fieldErrors(parsed.error), message: firstError(parsed.error) });
		}

		const updated = await updateProject(user.id, event.params.id, parsed.data);
		if (!updated) return fail(404, { errors: {}, message: 'Project not found.' });

		setFlashMessage(event, 'Project updated.');
		throw redirect(303, `/projects/${event.params.id}`);
	}
};
