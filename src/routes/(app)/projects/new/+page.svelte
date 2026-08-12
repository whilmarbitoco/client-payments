<script lang="ts">
	import { titleFor } from '$lib/app';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import ProjectForm from '$lib/components/ProjectForm.svelte';

	let { data, form } = $props();
</script>

<svelte:head><title>{titleFor('New project')}</title></svelte:head>

<div class="mx-auto max-w-4xl">
	<nav class="text-sm text-gray-500" aria-label="Breadcrumb">
		<a href="/projects" class="tap hover:text-blue-600">Projects</a>
		<span aria-hidden="true"> / </span>
		<span class="text-gray-900">New</span>
	</nav>
	<h1 class="mt-2 text-2xl font-bold tracking-tight text-gray-900">New project</h1>
	<p class="mt-1 text-sm text-gray-500">
		Add pricing, milestones, and a payment schedule now, or come back to them later.
	</p>

	<div class="mt-6">
		{#if data.clients.length === 0}
			<div class="rounded-xl border border-gray-200 bg-white shadow-sm">
				<EmptyState
					title="You need a client first."
					description="Projects always belong to a client, so create one to get started."
					actionLabel="Create client"
					actionHref="/clients/new"
				/>
			</div>
		{:else}
			<ProjectForm
				clients={data.clients}
				initial={{ clientId: data.presetClientId, status: 'ACTIVE' }}
				errors={form?.errors ?? {}}
				action="?/create"
				submitLabel="Create project"
				cancelHref="/projects"
			/>
		{/if}
	</div>
</div>
