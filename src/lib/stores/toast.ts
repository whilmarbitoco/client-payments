import { writable } from 'svelte/store';

export type ToastType = 'success' | 'error' | 'info';

export interface ToastItem {
	id: number;
	message: string;
	type: ToastType;
}

export const toasts = writable<ToastItem[]>([]);

let nextId = 1;

export function toast(message: string, type: ToastType = 'success', timeout = 3500): void {
	const id = nextId++;
	toasts.update((list) => [...list, { id, message, type }]);
	setTimeout(() => {
		toasts.update((list) => list.filter((t) => t.id !== id));
	}, timeout);
}
