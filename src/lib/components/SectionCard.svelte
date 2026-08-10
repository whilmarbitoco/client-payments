<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		title,
		description = '',
		id = '',
		actions,
		children
	}: {
		title: string;
		description?: string;
		id?: string;
		actions?: Snippet;
		children: Snippet;
	} = $props();
</script>

<section id={id || undefined} class="rounded-lg border border-gray-200 bg-white">
	<header
		class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2 border-b border-gray-200 px-4 py-3 md:px-5"
	>
		<div>
			<h2 class="text-[0.9375rem] font-semibold text-gray-900">{title}</h2>
			{#if description}
				<p class="mt-0.5 text-xs text-gray-500">{description}</p>
			{/if}
		</div>
		{#if actions}
			<div class="flex flex-wrap items-center gap-2">{@render actions()}</div>
		{/if}
	</header>
	{@render children()}
</section>
