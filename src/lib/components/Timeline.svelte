<script lang="ts">
	import Badge from '$lib/components/Badge.svelte';
	import { formatDateTime } from '$lib/utils/dates';

	interface TimelineEvent {
		eventType: string;
		description: string;
		createdAt: Date | string;
		visibility?: string;
	}

	let {
		events,
		timeZone,
		showVisibility = false
	}: { events: TimelineEvent[]; timeZone: string; showVisibility?: boolean } = $props();
</script>

<ol class="relative">
	{#each events as event, index}
		<li class="flex gap-3">
			<!-- The rail: a filled node for anything the client can see. -->
			<div class="flex w-2 flex-col items-center pt-1.5">
				<span
					class={`h-1.5 w-1.5 shrink-0 rounded-full ${
						event.visibility === 'PUBLIC' ? 'bg-blue-600' : 'bg-gray-300'
					}`}
					aria-hidden="true"
				></span>
				{#if index < events.length - 1}
					<span class="mt-1 w-px flex-1 bg-gray-200" aria-hidden="true"></span>
				{/if}
			</div>
			<div class={`min-w-0 flex-1 ${index < events.length - 1 ? 'pb-4' : ''}`}>
				<div class="flex flex-wrap items-baseline gap-x-2 gap-y-1">
					<p class="text-sm text-gray-900">{event.description}</p>
					{#if showVisibility && event.visibility === 'PUBLIC'}
						<Badge label="Client sees this" variant="blue" size="sm" dot={false} />
					{/if}
				</div>
				<p class="num mt-0.5 text-xs text-gray-500">
					{formatDateTime(event.createdAt, timeZone)}
				</p>
			</div>
		</li>
	{/each}
</ol>
