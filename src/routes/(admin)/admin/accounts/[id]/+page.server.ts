import { error, fail, redirect } from '@sveltejs/kit';
import { deleteAccount, getAccount, reinstateUser, suspendUser } from '$lib/server/admin';
import { setFlashMessage } from '$lib/server/flash';
import { formObject } from '$lib/validation/forms';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const account = await getAccount(event.params.id);
	if (!account) throw error(404, 'Not found');
	return { account, timeZone: event.locals.timeZone };
};

export const actions: Actions = {
	suspend: async (event) => {
		const data = formObject(await event.request.formData());
		const typed = typeof data.email === 'string' ? data.email : '';

		// The typed value is re-checked on the server, so the confirmation holds
		// with JavaScript disabled — the modal only uses it to enable the button.
		const result = await suspendUser(event.params.id, typed);
		if (result === 'not_found') return fail(404, { message: 'That account no longer exists.' });
		if (result === 'already') return fail(400, { message: 'That account is already suspended.' });
		if (result === 'email_mismatch') {
			return fail(400, { message: 'The email you typed does not match this account.' });
		}
		if (result === 'is_admin') {
			return fail(400, {
				message: 'That account is an operator. Remove it from ADMIN_EMAILS first.'
			});
		}
		return { success: true };
	},

	reinstate: async (event) => {
		const result = await reinstateUser(event.params.id);
		if (result === 'not_found') return fail(404, { message: 'That account no longer exists.' });
		return { success: true };
	},

	delete: async (event) => {
		const data = formObject(await event.request.formData());
		const typed = typeof data.email === 'string' ? data.email : '';

		const result = await deleteAccount(event.params.id, typed);
		if (result === 'not_found') return fail(404, { message: 'That account no longer exists.' });
		if (result === 'email_mismatch') {
			return fail(400, { message: 'The email you typed does not match this account.' });
		}
		if (result === 'is_admin') {
			return fail(400, {
				message: 'That account is an operator. Remove it from ADMIN_EMAILS first.'
			});
		}

		// The account is gone, so there is no detail page to return to. Land on
		// the list with a flash — the account simply will not be there.
		setFlashMessage(event, 'Account permanently deleted.');
		throw redirect(303, '/admin/accounts');
	}
};
