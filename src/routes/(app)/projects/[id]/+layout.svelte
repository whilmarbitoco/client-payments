<script lang="ts">
	import { page } from '$app/state';
	import { titleFor } from '$lib/app';
	import Badge from '$lib/components/Badge.svelte';
	import { deliveryStatusMeta, projectStatusMeta } from '$lib/utils/labels';

	let { data, children } = $props();

	const project = $derived(data.project);
	const status = $derived(projectStatusMeta(project.status));
	const delivery = $derived(deliveryStatusMeta(project.delivery.status));

	const tabs = $derived([
		{ href: `/projects/${project.id}`, label: 'Overview' },
		{ href: `/projects/${project.id}/payments`, label: 'Payments & schedules' },
		{ href: `/projects/${project.id}/files`, label: 'Files & timeline' },
		{ href: `/projects/${project.id}/settings`, label: 'Settings' }
	]);

	/** Only the exact path is current — otherwise Overview matches every tab. */
	const isCurrent = (href: string) => page.url.pathname === href;
</script>

<svelte:head><title>{titleFor(project.name)}</title></svelte:head>

<nav class="text-xs text-gray-500" aria-label="Breadcrumb">
	<a href="/projects" class="hover:text-gray-900">Projects</a>
	<span aria-hidden="true" class="px-1">/</span>
	<span class="text-gray-700">{project.name}</span>
</nav>

<header class="mt-3 flex flex-wrap items-start justify-between gap-4">
	<div class="min-w-0">
		<h1 class="text-[1.75rem] leading-tight font-semibold text-gray-900">{project.name}</h1>
		<p class="mt-1.5 text-sm text-gray-600">
			<a href="/clients/{data.client.id}" class="font-medium hover:text-gray-900">
				{data.client.name}
			</a>
			{#if data.client.company}
				<span class="text-gray-400"> · {data.client.company}</span>
			{/if}
		</p>
		<div class="mt-3 flex flex-wrap items-center gap-2">
			<Badge label={status.label} variant={status.variant} />
			<Badge label={delivery.label} variant={delivery.variant} />
			{#if project.delivery.status === 'OVERDUE'}
				<span class="text-xs text-red-700">
					<span class="num">{project.delivery.daysOverdue}</span>
					{project.delivery.daysOverdue === 1 ? 'day' : 'days'} overdue
				</span>
			{:else if project.delivery.status === 'ON_TRACK'}
				<span class="text-xs text-gray-500">
					<span class="num">{project.delivery.daysRemaining}</span>
					{project.delivery.daysRemaining === 1 ? 'day' : 'days'} remaining
				</span>
			{/if}
		</div>
	</div>

	<a href="/projects/{project.id}/payments" class="btn-primary btn-lg">Record payment</a>
</header>

<!-- Tabs are real routes, so each one is bookmarkable and the back button works. -->
<nav
	class="mt-6 -mb-px flex gap-1 overflow-x-auto border-b border-gray-200"
	aria-label="Project sections"
>
	{#each tabs as tab}
		{@const current = isCurrent(tab.href)}
		<a
			href={tab.href}
			aria-current={current ? 'page' : undefined}
			class={`-mb-px border-b-2 px-3 py-2.5 text-sm font-medium whitespace-nowrap transition-colors ${
				current
					? 'border-blue-600 text-blue-800'
					: 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-900'
			}`}
		>
			{tab.label}
		</a>
	{/each}
</nav>

<div class="mt-6">
	{@render children()}
</div>
