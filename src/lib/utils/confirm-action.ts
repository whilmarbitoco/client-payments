import { confirmDialog } from '$lib/stores/confirm';

interface ConfirmOptions {
	title: string;
	message: string;
	confirmLabel?: string;
	danger?: boolean;
}

/**
 * Svelte action that gates a form submission behind the confirmation dialog.
 *
 * Declare it before `use:enhanceFeedback` so it sees the submit event first: it
 * stops the event, asks, and only then re-submits, letting `enhance` take over
 * normally on the second pass.
 */
export function confirmSubmit(node: HTMLFormElement, options: ConfirmOptions) {
	let current = options;
	let confirmed = false;

	async function handleSubmit(event: SubmitEvent) {
		if (confirmed) {
			confirmed = false;
			return;
		}
		event.preventDefault();
		event.stopImmediatePropagation();

		const submitter = event.submitter instanceof HTMLElement ? event.submitter : null;
		const ok = await confirmDialog({
			title: current.title,
			message: current.message,
			confirmLabel: current.confirmLabel ?? 'Confirm',
			danger: current.danger ?? true
		});
		if (!ok) return;

		confirmed = true;
		node.requestSubmit((submitter as HTMLButtonElement | null) ?? undefined);
	}

	node.addEventListener('submit', handleSubmit, true);

	return {
		update(next: ConfirmOptions) {
			current = next;
		},
		destroy() {
			node.removeEventListener('submit', handleSubmit, true);
		}
	};
}
