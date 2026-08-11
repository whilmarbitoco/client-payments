<script lang="ts">
	let {
		label,
		value,
		hint = '',
		tone = 'neutral',
		href = ''
	}: {
		label: string;
		value: string;
		hint?: string;
		tone?: 'neutral' | 'positive' | 'warning' | 'danger';
		href?: string;
	} = $props();

	const toneClasses = {
		neutral: 'text-gray-900',
		positive: 'text-green-700',
		warning: 'text-amber-700',
		danger: 'text-red-700'
	} as const;
</script>

<svelte:element
	this={href ? 'a' : 'div'}
	href={href || undefined}
	class={`group block rounded-lg border border-gray-200 bg-white px-4 py-3.5 ${
		href ? 'transition-colors hover:border-gray-400' : ''
	}`}
>
	<p class="eyebrow">{label}</p>
	<!-- Seven-figure amounts are one unbreakable "word"; without this they push the
	     page sideways in a narrow grid column. -->
	<p class={`num mt-2 text-[1.6rem] leading-none font-semibold break-words ${toneClasses[tone]}`}>
		{value}
	</p>
	{#if hint}
		<p class="mt-2 text-xs text-gray-500">{hint}</p>
	{/if}
</svelte:element>
