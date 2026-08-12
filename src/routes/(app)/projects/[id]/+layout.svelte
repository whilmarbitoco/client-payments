<script lang="ts">
	import { page } from '$app/state';
	import { titleFor } from '$lib/app';
	import Badge from '$lib/components/Badge.svelte';
	import Modal from '$lib/components/Modal.svelte';
	import { confirmSubmit } from '$lib/utils/confirm-action';
	import { enhanceFeedback } from '$lib/utils/enhance';
	import { toast } from '$lib/stores/toast';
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

	let shareOpen = $state(false);
	let copied = $state(false);

	async function copyLink(url: string) {
		try {
			await navigator.clipboard.writeText(url);
			copied = true;
			toast('Public link copied.', 'success');
			setTimeout(() => (copied = false), 2500);
		} catch {
			toast('Could not copy the link. Select it and copy manually.', 'error');
		}
	}
</script>

<svelte:head><title>{titleFor(project.name)}</title></svelte:head>

<nav class="text-xs text-gray-500" aria-label="Breadcrumb">
	<a href="/projects" class="tap hover:text-gray-900">Projects</a>
	<span aria-hidden="true" class="px-1">/</span>
	<span class="text-gray-700">{project.name}</span>
</nav>

<header class="mt-3 flex flex-wrap items-start justify-between gap-4">
	<div class="min-w-0">
		<h1 class="text-[1.75rem] leading-tight font-semibold text-gray-900">{project.name}</h1>
		<p class="mt-1.5 text-sm text-gray-600">
			<a href="/clients/{data.client.id}" class="tap font-medium hover:text-gray-900">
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

	<div class="flex flex-wrap items-center gap-2">
		<button type="button" class="btn-quiet btn-lg" onclick={() => (shareOpen = true)}>
			{#if data.publicUrl}
				<span class="h-1.5 w-1.5 rounded-full bg-green-600" aria-hidden="true"></span>
			{/if}
			Share
			<span class="sr-only">
				{data.publicUrl ? '— sharing is on' : '— sharing is off'}
			</span>
		</button>
		<a href="/projects/{project.id}/payments" class="btn-primary btn-lg">Record payment</a>
	</div>
</header>

<!-- Tabs are real routes, so each one is bookmarkable and the back button works. -->
<nav
	class="relative mt-6 -mb-px scrollbar-hidden flex gap-1 overflow-x-auto border-b border-gray-200"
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

<Modal
	bind:open={shareOpen}
	title="Client link"
	description="A read-only page you can send to the client."
>
	<div class="space-y-3">
		{#if data.publicUrl}
			<Badge label="Sharing is on" variant="green" size="sm" />
			<div class="flex items-center gap-2">
				<input
					readonly
					value={data.publicUrl}
					aria-label="Public project link"
					class="field num bg-gray-50 text-xs"
				/>
				<button type="button" class="btn-quiet" onclick={() => copyLink(data.publicUrl!)}>
					{copied ? 'Copied' : 'Copy'}
				</button>
			</div>
			<div class="flex flex-wrap gap-2">
				<a href={data.publicUrl} target="_blank" rel="noopener" class="btn-quiet">Open preview</a>
				<form
					method="POST"
					action="/projects/{project.id}?/share"
					use:confirmSubmit={{
						title: 'Regenerate the link?',
						message:
							'The current link stops working straight away, and anyone using it will need the new one.',
						confirmLabel: 'Regenerate link'
					}}
					use:enhanceFeedback={{ successMessage: 'Public link regenerated.' }}
				>
					<input type="hidden" name="mode" value="regenerate" />
					<button type="submit" class="btn-quiet">Regenerate</button>
				</form>
				<form
					method="POST"
					action="/projects/{project.id}?/share"
					use:confirmSubmit={{
						title: 'Turn off sharing?',
						message: 'The client loses access to the project page straight away.',
						confirmLabel: 'Turn off sharing'
					}}
					use:enhanceFeedback={{ successMessage: 'Public sharing turned off.' }}
				>
					<input type="hidden" name="mode" value="disable" />
					<button type="submit" class="btn-danger">Turn off</button>
				</form>
			</div>
		{:else}
			<p class="text-sm text-gray-600">
				Sharing is off. Nobody outside your account can see this project.
			</p>
			{#if project.status === 'DRAFT' || project.status === 'CANCELLED'}
				<p class="text-xs text-amber-700">
					Draft and cancelled projects are never shared. Mark the project active first.
				</p>
			{/if}
			<form
				method="POST"
				action="/projects/{project.id}?/share"
				use:enhanceFeedback={{ successMessage: 'Public sharing turned on.' }}
			>
				<input type="hidden" name="mode" value="enable" />
				<button type="submit" class="btn-primary">Turn on sharing</button>
			</form>
		{/if}
	</div>
</Modal>
