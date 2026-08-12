import { error, fail, redirect } from '@sveltejs/kit';
import { listClientOptions } from '$lib/server/clients';
import {
	deleteProject,
	getProjectDetail,
	publicOrigin,
	setProjectStatus,
	updatePublicSharing,
	updateProject
} from '$lib/server/projects';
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
	const user = requireUser(event);
	// The share panel lives here now, so the link has to be built from the
	// configured origin rather than the internal one the proxy hands us.
	const detail = await getProjectDetail(user.id, event.params.id, publicOrigin(event.url.origin));
	if (!detail) throw error(404, 'Project not found');

	const clients = await listClientOptions(user.id);

	return {
		clients,
		publicUrl: detail.publicUrl,
		/** Lets the delete button explain itself before the server refuses. */
		hasActivePayments: detail.payments.some((payment) => payment.status === 'ACTIVE'),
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

	share: async (event) => {
		const user = requireUser(event);
		const data = formObject(await event.request.formData());
		const mode = data.mode;
		if (mode !== 'enable' && mode !== 'disable' && mode !== 'regenerate') {
			return fail(400, { message: 'Unknown sharing action.' });
		}
		const result = await updatePublicSharing(user.id, event.params.id, mode);
		return result ? { success: true } : fail(404, { message: NOT_FOUND });
	},

	deleteProject: async (event) => {
		const user = requireUser(event);
		const result = await deleteProject(user.id, event.params.id);
		if (result === 'not_found') return fail(404, { message: NOT_FOUND });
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
