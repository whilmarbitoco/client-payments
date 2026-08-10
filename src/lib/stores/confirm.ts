import { writable } from 'svelte/store';

export interface ConfirmRequest {
	title: string;
	message: string;
	confirmLabel: string;
	danger?: boolean;
	resolve: (confirmed: boolean) => void;
}

export const confirmState = writable<ConfirmRequest | null>(null);

/** Opens a confirmation dialog and resolves with the user's choice. */
export function confirmDialog(options: {
	title: string;
	message: string;
	confirmLabel?: string;
	danger?: boolean;
}): Promise<boolean> {
	return new Promise((resolve) => {
		confirmState.set({
			title: options.title,
			message: options.message,
			confirmLabel: options.confirmLabel ?? 'Confirm',
			danger: options.danger ?? false,
			resolve
		});
	});
}
