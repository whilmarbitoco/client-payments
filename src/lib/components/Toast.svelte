<script lang="ts">
	import { toasts } from '$lib/stores/toast';
	import type { ToastItem } from '$lib/stores/toast';

	function dismiss(id: number) {
		toasts.update((list) => list.filter((t) => t.id !== id));
	}
</script>

<div
	class="pointer-events-none fixed inset-x-0 top-0 z-50 flex flex-col items-center gap-2 p-4 sm:items-end"
	aria-live="polite"
>
	{#each $toasts as item (item.id)}
		{@const variant =
			item.type === 'success'
				? 'border-green-200 bg-green-50 text-green-800'
				: item.type === 'error'
					? 'border-red-200 bg-red-50 text-red-800'
					: 'border-blue-200 bg-blue-50 text-blue-800'}
		<!-- Failures interrupt (`alert`); everything else waits its turn (`status`). -->
		<div
			role={item.type === 'error' ? 'alert' : 'status'}
			class={`pointer-events-auto flex w-full max-w-sm items-center justify-between gap-3 rounded-lg border px-4 py-3 text-left text-sm shadow-sm ${variant}`}
		>
			<span>{item.message}</span>
			<button
				type="button"
				aria-label="Dismiss notification"
				class="-my-2 -mr-2 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded text-xs opacity-60 hover:opacity-100"
				onclick={() => dismiss(item.id)}
			>
				<span aria-hidden="true">✕</span>
			</button>
		</div>
	{/each}
</div>
