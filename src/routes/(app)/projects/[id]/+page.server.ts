import { error, fail, redirect } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { requireUser } from '$lib/server/auth-helpers';
import { setFlashMessage } from '$lib/server/flash';
import {
	deleteProject,
	getProjectDetail,
	setProjectStatus,
	updatePublicSharing
} from '$lib/server/projects';
import {
	addAdjustment,
	addProjectItem,
	addSchedule,
	cancelSchedule,
	deleteAdjustment,
	deleteProjectItem,
	restoreSchedule,
	updateAdjustment,
	updateProjectItem,
	updateSchedule
} from '$lib/server/project-lines';
import {
	addMilestone,
	deleteMilestone,
	moveMilestone,
	setMilestoneStatus,
	updateMilestone
} from '$lib/server/milestones';
import { recordPayment, updatePayment, voidPayment } from '$lib/server/payments';
import { deleteProjectFile, uploadProjectFile } from '$lib/server/files';
import { firstError } from '$lib/validation/common';
import { formObject } from '$lib/validation/forms';
import {
	adjustmentSchema,
	itemSchema,
	milestoneSchema,
	scheduleSchema
} from '$lib/validation/projects';
import { paymentFormSchema } from '$lib/validation/payments';
import { fileUploadSchema } from '$lib/validation/files';
import { MILESTONE_STATUSES, PROJECT_STATUSES } from '$lib/types';
import type { MilestoneStatus, ProjectStatus } from '$lib/types';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const user = requireUser(event);
	const detail = await getProjectDetail(user.id, event.params.id, publicOrigin(event.url.origin));
	if (!detail) throw error(404, 'Project not found');
	return { ...detail, timeZone: event.locals.timeZone };
};

/** Public links use PUBLIC_ORIGIN when configured, falling back to the request origin. */
function publicOrigin(requestOrigin: string): string {
	return env.PUBLIC_ORIGIN || env.ORIGIN || requestOrigin;
}

const NOT_FOUND = 'That record no longer exists, or it is not yours.';

export const actions: Actions = {
	// ------------------------------ Pricing items ------------------------------
	addItem: async (event) => {
		const user = requireUser(event);
		const parsed = itemSchema.safeParse(formObject(await event.request.formData()));
		if (!parsed.success) return fail(400, { message: firstError(parsed.error) });
		const ok = await addProjectItem(user.id, event.params.id, parsed.data);
		return ok ? { success: true } : fail(404, { message: NOT_FOUND });
	},

	updateItem: async (event) => {
		const user = requireUser(event);
		const data = formObject(await event.request.formData());
		const parsed = itemSchema.safeParse(data);
		if (!parsed.success) return fail(400, { message: firstError(parsed.error) });
		const ok = await updateProjectItem(user.id, data.itemId ?? '', parsed.data);
		return ok ? { success: true } : fail(404, { message: NOT_FOUND });
	},

	deleteItem: async (event) => {
		const user = requireUser(event);
		const data = formObject(await event.request.formData());
		const ok = await deleteProjectItem(user.id, data.itemId ?? '');
		return ok ? { success: true } : fail(404, { message: NOT_FOUND });
	},

	// ------------------------------- Adjustments -------------------------------
	addAdjustment: async (event) => {
		const user = requireUser(event);
		const parsed = adjustmentSchema.safeParse(formObject(await event.request.formData()));
		if (!parsed.success) return fail(400, { message: firstError(parsed.error) });
		const ok = await addAdjustment(user.id, event.params.id, parsed.data);
		return ok ? { success: true } : fail(404, { message: NOT_FOUND });
	},

	updateAdjustment: async (event) => {
		const user = requireUser(event);
		const data = formObject(await event.request.formData());
		const parsed = adjustmentSchema.safeParse(data);
		if (!parsed.success) return fail(400, { message: firstError(parsed.error) });
		const ok = await updateAdjustment(user.id, data.adjustmentId ?? '', parsed.data);
		return ok ? { success: true } : fail(404, { message: NOT_FOUND });
	},

	deleteAdjustment: async (event) => {
		const user = requireUser(event);
		const data = formObject(await event.request.formData());
		const ok = await deleteAdjustment(user.id, data.adjustmentId ?? '');
		return ok ? { success: true } : fail(404, { message: NOT_FOUND });
	},

	// ----------------------------- Payment schedule -----------------------------
	addSchedule: async (event) => {
		const user = requireUser(event);
		const parsed = scheduleSchema.safeParse(formObject(await event.request.formData()));
		if (!parsed.success) return fail(400, { message: firstError(parsed.error) });
		const ok = await addSchedule(user.id, event.params.id, parsed.data);
		return ok ? { success: true } : fail(404, { message: NOT_FOUND });
	},

	updateSchedule: async (event) => {
		const user = requireUser(event);
		const data = formObject(await event.request.formData());
		const parsed = scheduleSchema.safeParse(data);
		if (!parsed.success) return fail(400, { message: firstError(parsed.error) });
		const ok = await updateSchedule(user.id, data.scheduleId ?? '', parsed.data);
		return ok ? { success: true } : fail(404, { message: NOT_FOUND });
	},

	cancelSchedule: async (event) => {
		const user = requireUser(event);
		const data = formObject(await event.request.formData());
		const ok = await cancelSchedule(user.id, data.scheduleId ?? '');
		return ok ? { success: true } : fail(404, { message: NOT_FOUND });
	},

	restoreSchedule: async (event) => {
		const user = requireUser(event);
		const data = formObject(await event.request.formData());
		const ok = await restoreSchedule(user.id, data.scheduleId ?? '');
		return ok ? { success: true } : fail(404, { message: NOT_FOUND });
	},

	// -------------------------------- Milestones --------------------------------
	addMilestone: async (event) => {
		const user = requireUser(event);
		const parsed = milestoneSchema.safeParse(formObject(await event.request.formData()));
		if (!parsed.success) return fail(400, { message: firstError(parsed.error) });
		const ok = await addMilestone(user.id, event.params.id, parsed.data);
		return ok ? { success: true } : fail(404, { message: NOT_FOUND });
	},

	updateMilestone: async (event) => {
		const user = requireUser(event);
		const data = formObject(await event.request.formData());
		const parsed = milestoneSchema.safeParse(data);
		if (!parsed.success) return fail(400, { message: firstError(parsed.error) });
		const ok = await updateMilestone(user.id, data.milestoneId ?? '', parsed.data);
		return ok ? { success: true } : fail(404, { message: NOT_FOUND });
	},

	setMilestoneStatus: async (event) => {
		const user = requireUser(event);
		const data = formObject(await event.request.formData());
		const status = data.status as MilestoneStatus;
		if (!MILESTONE_STATUSES.includes(status)) {
			return fail(400, { message: 'Select a valid milestone status.' });
		}
		const ok = await setMilestoneStatus(user.id, data.milestoneId ?? '', status);
		return ok ? { success: true } : fail(404, { message: NOT_FOUND });
	},

	moveMilestone: async (event) => {
		const user = requireUser(event);
		const data = formObject(await event.request.formData());
		const direction = data.direction === 'up' ? 'up' : 'down';
		const ok = await moveMilestone(user.id, data.milestoneId ?? '', direction);
		return ok
			? { success: true }
			: fail(400, { message: 'That milestone cannot move any further.' });
	},

	deleteMilestone: async (event) => {
		const user = requireUser(event);
		const data = formObject(await event.request.formData());
		const ok = await deleteMilestone(user.id, data.milestoneId ?? '');
		return ok ? { success: true } : fail(404, { message: NOT_FOUND });
	},

	// --------------------------------- Payments ---------------------------------
	recordPayment: async (event) => {
		const user = requireUser(event);
		const data = await event.request.formData();
		const parsed = paymentFormSchema.safeParse(formObject(data));
		if (!parsed.success) return fail(400, { message: firstError(parsed.error) });

		const paymentId = await recordPayment(user.id, event.params.id, parsed.data);
		if (!paymentId) return fail(404, { message: NOT_FOUND });

		const proof = data.get('proof');
		if (proof instanceof File && proof.size > 0) {
			const upload = await uploadProjectFile(user.id, event.params.id, proof, {
				category: 'PAYMENT_PROOF',
				visibility: 'PRIVATE',
				paymentId
			});
			if (!upload.ok) {
				// The payment itself is recorded; only the attachment failed.
				return fail(400, { message: `Payment saved, but the proof was not: ${upload.message}` });
			}
		}

		return { success: true };
	},

	updatePayment: async (event) => {
		const user = requireUser(event);
		const data = await event.request.formData();
		const values = formObject(data);
		const parsed = paymentFormSchema.safeParse(values);
		if (!parsed.success) return fail(400, { message: firstError(parsed.error) });

		const paymentId = values.paymentId ?? '';
		const ok = await updatePayment(user.id, paymentId, parsed.data);
		if (!ok) return fail(404, { message: NOT_FOUND });

		const proof = data.get('proof');
		if (proof instanceof File && proof.size > 0) {
			const upload = await uploadProjectFile(user.id, event.params.id, proof, {
				category: 'PAYMENT_PROOF',
				visibility: 'PRIVATE',
				paymentId
			});
			if (!upload.ok)
				return fail(400, { message: `Payment saved, but the proof was not: ${upload.message}` });
		}

		return { success: true };
	},

	voidPayment: async (event) => {
		const user = requireUser(event);
		const data = formObject(await event.request.formData());
		const ok = await voidPayment(user.id, data.paymentId ?? '');
		return ok ? { success: true } : fail(404, { message: NOT_FOUND });
	},

	// ----------------------------------- Files -----------------------------------
	uploadFile: async (event) => {
		const user = requireUser(event);
		const data = await event.request.formData();
		const parsed = fileUploadSchema.safeParse(formObject(data));
		if (!parsed.success) return fail(400, { message: firstError(parsed.error) });

		const file = data.get('file');
		const upload = await uploadProjectFile(
			user.id,
			event.params.id,
			file instanceof File ? file : null,
			parsed.data
		);
		return upload.ok
			? { success: true }
			: fail(400, { message: upload.message ?? 'Upload failed.' });
	},

	deleteFile: async (event) => {
		const user = requireUser(event);
		const data = formObject(await event.request.formData());
		const ok = await deleteProjectFile(user.id, data.fileId ?? '');
		return ok ? { success: true } : fail(404, { message: NOT_FOUND });
	},

	// ------------------------------ Project status -------------------------------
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

	// ------------------------------ Public sharing -------------------------------
	share: async (event) => {
		const user = requireUser(event);
		const data = formObject(await event.request.formData());
		const action = data.mode;
		if (action !== 'enable' && action !== 'disable' && action !== 'regenerate') {
			return fail(400, { message: 'Unknown sharing action.' });
		}
		const result = await updatePublicSharing(user.id, event.params.id, action);
		return result ? { success: true } : fail(404, { message: NOT_FOUND });
	},

	// -------------------------------- Deletion ---------------------------------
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
