<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * Built on the native `<dialog>` element, so focus trapping, the Escape key,
	 * inert background content, and the top-layer stacking all come from the
	 * platform rather than from hand-rolled JavaScript.
	 */
	let {
		open = $bindable(false),
		title,
		description = '',
		size = 'md',
		children,
		footer
	}: {
		open?: boolean;
		title: string;
		description?: string;
		size?: 'sm' | 'md' | 'lg' | 'xl';
		children: Snippet;
		footer?: Snippet;
	} = $props();

	let dialog = $state<HTMLDialogElement>();

	const widths = {
		sm: 'max-w-md',
		md: 'max-w-xl',
		lg: 'max-w-3xl',
		xl: 'max-w-5xl'
	} as const;

	$effect(() => {
		if (!dialog) return;
		if (open && !dialog.open) dialog.showModal();
		else if (!open && dialog.open) dialog.close();
	});

	/** Clicking the backdrop — the dialog element itself — dismisses. */
	function onBackdropClick(event: MouseEvent) {
		if (event.target !== dialog) return;
		const box = dialog.getBoundingClientRect();
		const inside =
			event.clientX >= box.left &&
			event.clientX <= box.right &&
			event.clientY >= box.top &&
			event.clientY <= box.bottom;
		if (!inside) open = false;
	}
</script>

<dialog
	bind:this={dialog}
	onclose={() => (open = false)}
	onclick={onBackdropClick}
	aria-labelledby="modal-title"
	class={`m-auto w-[calc(100vw-2rem)] rounded-lg border border-gray-200 bg-white p-0 text-gray-900 shadow-2xl backdrop:bg-gray-900/30 backdrop:backdrop-blur-[1px] ${widths[size]}`}
>
	<div class="flex max-h-[85vh] flex-col">
		<header class="flex items-start justify-between gap-4 border-b border-gray-200 px-5 py-4">
			<div>
				<h2 id="modal-title" class="text-base font-semibold text-gray-900">{title}</h2>
				{#if description}
					<p class="mt-0.5 text-xs text-gray-500">{description}</p>
				{/if}
			</div>
			<button
				type="button"
				onclick={() => (open = false)}
				aria-label="Close"
				class="-mt-1 -mr-1 rounded-md p-1.5 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-900"
			>
				<svg
					viewBox="0 0 20 20"
					fill="none"
					stroke="currentColor"
					stroke-width="1.5"
					stroke-linecap="round"
					class="h-4 w-4"
					aria-hidden="true"
				>
					<path d="M5 5l10 10M15 5L5 15" />
				</svg>
			</button>
		</header>

		<div class="flex-1 overflow-y-auto px-5 py-5">
			{@render children()}
		</div>

		{#if footer}
			<footer class="flex justify-end gap-2 border-t border-gray-200 bg-gray-50 px-5 py-3">
				{@render footer()}
			</footer>
		{/if}
	</div>
</dialog>
