<script lang="ts">
	import { titleFor } from '$lib/app';
	import ProjectForm from '$lib/components/ProjectForm.svelte';

	let { data, form } = $props();
</script>

<svelte:head><title>{titleFor(`Edit ${data.project.name}`)}</title></svelte:head>

<div class="mx-auto max-w-4xl">
	<nav class="text-sm text-gray-500" aria-label="Breadcrumb">
		<a href="/projects" class="hover:text-blue-600">Projects</a>
		<span aria-hidden="true"> / </span>
		<a href="/projects/{data.project.id}" class="hover:text-blue-600">{data.project.name}</a>
		<span aria-hidden="true"> / </span>
		<span class="text-gray-900">Edit</span>
	</nav>
	<h1 class="mt-2 text-2xl font-bold tracking-tight text-gray-900">Edit project</h1>
	<p class="mt-1 text-sm text-gray-500">
		Pricing, milestones, and payments are managed on the project page.
	</p>

	<div class="mt-6">
		<ProjectForm
			clients={data.clients}
			initial={data.project}
			errors={form?.errors ?? {}}
			action="?/update"
			submitLabel="Save changes"
			cancelHref={`/projects/${data.project.id}`}
			withLines={false}
			successMessage="Project updated."
		/>
	</div>
</div>
