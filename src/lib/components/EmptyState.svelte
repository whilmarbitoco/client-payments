<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		title,
		description = '',
		actionLabel = '',
		actionHref = '',
		children
	}: {
		title: string;
		description?: string;
		actionLabel?: string;
		actionHref?: string;
		children?: Snippet;
	} = $props();
</script>

<div class="px-6 py-10 text-center">
	<p class="text-sm font-medium text-gray-900">{title}</p>
	{#if description}
		<p class="mx-auto mt-1 max-w-sm text-sm text-gray-500">{description}</p>
	{/if}
	{#if actionLabel && actionHref}
		<a href={actionHref} class="btn-primary mt-4 inline-flex">{actionLabel}</a>
	{/if}
	{#if children}
		<div class="mt-4 flex justify-center">{@render children()}</div>
	{/if}
</div>
