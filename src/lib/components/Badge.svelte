<script lang="ts">
	import type { BadgeVariant } from '$lib/utils/labels';
	import { badgeClasses, badgeDotClasses } from '$lib/utils/labels';

	let {
		label,
		variant = 'gray',
		size = 'md',
		dot = true
	}: { label: string; variant?: BadgeVariant; size?: 'sm' | 'md'; dot?: boolean } = $props();
</script>

<span
	class={`inline-flex items-center gap-1.5 rounded border font-medium whitespace-nowrap ${
		size === 'sm' ? 'px-1.5 py-px text-[11px]' : 'px-2 py-0.5 text-xs'
	} ${badgeClasses[variant]}`}
>
	{#if dot}
		<span class={`h-1.5 w-1.5 shrink-0 rounded-full ${badgeDotClasses[variant]}`} aria-hidden="true"
		></span>
	{/if}
	{label}
</span>
