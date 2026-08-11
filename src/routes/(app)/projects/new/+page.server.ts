import { fail, redirect } from '@sveltejs/kit';
import { listClientOptions } from '$lib/server/clients';
import { createProject } from '$lib/server/projects';
import { requireUser } from '$lib/server/auth-helpers';
import { setFlashMessage } from '$lib/server/flash';
import { fieldErrors, firstError } from '$lib/validation/common';
import { formObject, formRows } from '$lib/validation/forms';
import {
	ADJUSTMENT_FIELDS,
	ADJUSTMENT_IGNORED_FIELDS,
	ITEM_FIELDS,
	ITEM_IGNORED_FIELDS,
	MILESTONE_FIELDS,
	MILESTONE_IGNORED_FIELDS,
	SCHEDULE_FIELDS,
	projectCreateSchema
} from '$lib/validation/projects';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const user = requireUser(event);
	const clients = await listClientOptions(user.id);
	return { clients, presetClientId: event.url.searchParams.get('client') ?? '' };
};

export const actions: Actions = {
	create: async (event) => {
		const user = requireUser(event);
		const data = await event.request.formData();

		const parsed = projectCreateSchema.safeParse({
			project: formObject(data),
			items: formRows(data, ITEM_FIELDS, { ignore: ITEM_IGNORED_FIELDS }),
			adjustments: formRows(data, ADJUSTMENT_FIELDS, { ignore: ADJUSTMENT_IGNORED_FIELDS }),
			milestones: formRows(data, MILESTONE_FIELDS, { ignore: MILESTONE_IGNORED_FIELDS }),
			schedules: formRows(data, SCHEDULE_FIELDS)
		});

		if (!parsed.success) {
			const errors = fieldErrors(parsed.error);
			// Nested paths (`project.name`) are flattened for the form component.
			const flattened: Record<string, string> = {};
			for (const [key, message] of Object.entries(errors)) {
				flattened[key.replace(/^project\./, '')] = message;
			}
			return fail(400, { errors: flattened, message: firstError(parsed.error) });
		}

		const projectId = await createProject(user.id, parsed.data);
		if (!projectId) {
			return fail(400, {
				errors: { clientId: 'Select one of your clients.' },
				message: 'Client not found.'
			});
		}

		setFlashMessage(event, 'Project created.');
		throw redirect(303, `/projects/${projectId}`);
	}
};
