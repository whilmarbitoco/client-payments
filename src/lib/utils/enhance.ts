import { enhance } from '$app/forms';
import { toast } from '$lib/stores/toast';

interface EnhanceFeedbackOptions {
	successMessage?: string | ((result: unknown) => string);
	errorMessage?: string;
	/** Runs after a successful submission — used to close the containing modal. */
	onSuccess?: () => void;
}

/**
 * Wraps SvelteKit's `enhance` with toast feedback for every action result.
 * The clicked submit button is disabled and marked `.is-pending` while the
 * request is in flight so actions always visibly respond.
 */
export function enhanceFeedback(
	form: HTMLFormElement,
	options: EnhanceFeedbackOptions = {}
): ReturnType<typeof enhance> {
	const { successMessage, errorMessage, onSuccess } = options;
	return enhance(form, ({ submitter }) => {
		const button = submitter instanceof HTMLButtonElement ? submitter : null;
		if (button) {
			button.disabled = true;
			button.classList.add('is-pending');
		}
		return async ({ result, update }) => {
			if (result.type === 'success' || result.type === 'failure') {
				await update({ reset: result.type === 'success' });
				if (result.type === 'success') {
					const message =
						typeof successMessage === 'function' ? successMessage(result) : successMessage;
					if (message) toast(message, 'success');
					onSuccess?.();
				} else {
					toast(errorMessage ?? 'Something went wrong. Please try again.', 'error');
				}
			} else {
				if (result.type === 'redirect') onSuccess?.();
				await update();
			}
			if (button) {
				button.disabled = false;
				button.classList.remove('is-pending');
			}
		};
	});
}
