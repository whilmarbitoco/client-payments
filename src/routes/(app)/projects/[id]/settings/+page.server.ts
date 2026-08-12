import { fail, redirect } from '@sveltejs/kit';
import { listClientOptions } from '$lib/server/clients';
import { deleteProject, setProjectStatus, updateProject } from '$lib/server/projects';
import { requireUser } from '$lib/server/auth-helpers';
import { setFlashMessage } from '$lib/server/flash';
import { fieldErrors, firstError } from '$lib/validation/common';
import { formObject } from '$lib/validation/forms';
import { projectFormSchema } from '$lib/validation/projects';
import { PROJECT_STATUSES } from '$lib/types';
import type { ProjectStatus } from '$lib/types';
import type { Actions, PageServerLoad } from './$types';

const NOT_FOUND = 'That project no longer exists, or it is not yours.';

export const load: PageServerLoad = async (event) => {
	// Everything else about the project comes from the layout load.
	return { clients: await listClientOptions(requireUser(event).id) };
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

		// Stays on the page so the Details block can flip back to reading. A
		// redirect would also silence the toast: enhanceFeedback skips its
		// successMessage on a redirect result and relies on the flash cookie.
		return { success: true };
	},

	setStatus: async (event) => {
		const user = requireUser(event);
		const data = formObject(await event.request.formData());
		const status = data.status as ProjectStatus;
		if (!PROJECT_STATUSES.includes(status)) {
			return fail(400, { message: 'Select a valid project status.' });
		}
		const ok = await setProjectStatus(user.id, event.params.id, status);
		return ok ? { success: true } : fail(404, { message: NOT_FOUND });
	},

	deleteProject: async (event) => {
		const user = requireUser(event);
		const data = formObject(await event.request.formData());
		const result = await deleteProject(user.id, event.params.id, data.confirmName ?? '');
		if (result === 'not_found') return fail(404, { message: NOT_FOUND });
		if (result === 'name_mismatch') {
			return fail(400, { message: 'That name does not match the project.' });
		}
		if (result === 'has_payments') {
			return fail(400, {
				message:
					'This project has recorded payments. Cancel the project instead so its financial history is kept.'
			});
		}
		setFlashMessage(event, 'Project deleted.');
		throw redirect(303, '/projects');
	}
};
