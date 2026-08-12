<script lang="ts">
	import { titleFor } from '$lib/app';
	import ClientForm from '$lib/components/ClientForm.svelte';
</script>

<svelte:head><title>{titleFor('New client')}</title></svelte:head>

<div class="mx-auto max-w-2xl">
	<div class="flex items-center justify-between gap-3">
		<div>
			<h1 class="text-[1.75rem] leading-tight font-semibold text-gray-900">New client</h1>
			<p class="mt-1 text-sm text-gray-500">
				Add a client to start tracking projects and payments.
			</p>
		</div>
	</div>

	<div class="mt-6 rounded-lg border border-gray-200 bg-white p-6">
		<ClientForm action="?/create" submitLabel="Create client" cancelHref="/clients" />
	</div>
</div>
