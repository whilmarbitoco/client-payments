<script lang="ts">
	let {
		percent,
		label = 'Progress',
		hint = '',
		tone = 'blue'
	}: {
		percent: number | null;
		label?: string;
		hint?: string;
		tone?: 'blue' | 'green';
	} = $props();

	const width = $derived(percent === null ? 0 : Math.min(100, Math.max(0, percent)));
</script>

<div>
	<div class="flex items-baseline justify-between gap-3">
		<span class="eyebrow">{label}</span>
		<span class={`text-sm font-medium ${percent === null ? 'text-gray-400' : 'num text-gray-900'}`}>
			{percent === null ? 'Not configured' : `${percent}%`}
		</span>
	</div>
	<div
		class="mt-2 h-1.5 w-full overflow-hidden rounded-sm bg-gray-200"
		role="progressbar"
		aria-label={label}
		aria-valuenow={percent ?? undefined}
		aria-valuemin={0}
		aria-valuemax={100}
		aria-valuetext={percent === null ? 'Not configured' : `${percent} percent`}
	>
		<div
			class={`h-full rounded-sm transition-[width] duration-300 ${tone === 'green' ? 'bg-green-600' : 'bg-blue-600'}`}
			style={`width: ${width}%`}
		></div>
	</div>
	{#if hint}
		<p class="mt-1.5 text-xs text-gray-500">{hint}</p>
	{/if}
</div>
