<script lang="ts">
	import { confirmState } from '$lib/stores/confirm';

	let dialog = $state<HTMLDialogElement>();
	let request = $state($confirmState);
	$effect(() => {
		request = $confirmState;
		if (request && dialog && !dialog.open) dialog.showModal();
	});

	function close(confirmed: boolean) {
		const current = $confirmState;
		if (current) current.resolve(confirmed);
		confirmState.set(null);
		dialog?.close();
	}

	function onCancel() {
		close(false);
	}
</script>

<svelte:window
	onkeydown={(e) => {
		if (e.key === 'Escape' && $confirmState) close(false);
	}}
/>

<dialog
	bind:this={dialog}
	oncancel={(e) => {
		e.preventDefault();
		close(false);
	}}
	role="alertdialog"
	aria-labelledby="confirm-title"
	aria-describedby="confirm-message"
	class="m-auto max-h-[85dvh] w-[92vw] max-w-md overflow-y-auto rounded-xl border border-gray-200 bg-white p-0 text-gray-900 shadow-xl backdrop:bg-gray-900/40"
>
	{#if request}
		<div class="p-6">
			<h2 id="confirm-title" class="text-lg font-semibold text-gray-900">{request.title}</h2>
			<p id="confirm-message" class="mt-2 text-sm text-gray-600">{request.message}</p>
			<div class="mt-6 flex flex-wrap justify-end gap-3">
				<button type="button" class="btn-quiet btn-lg" onclick={() => close(false)}>
					Cancel
				</button>
				<button
					type="button"
					class={`rounded-lg px-4 py-2 text-sm font-medium text-white ${
						request.danger ? 'bg-red-600 hover:bg-red-700' : 'bg-blue-600 hover:bg-blue-700'
					}`}
					onclick={() => close(true)}
				>
					{request.confirmLabel}
				</button>
			</div>
		</div>
	{/if}
</dialog>
