<script lang="ts">
	import { titleFor } from '$lib/app';
	import ClientForm from '$lib/components/ClientForm.svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	const initial = $derived({
		name: data.client.name,
		company: data.client.company ?? '',
		email: data.client.email ?? '',
		phone: data.client.phone ?? '',
		address: data.client.address ?? '',
		notes: data.client.notes ?? ''
	});
</script>

<svelte:head><title>{titleFor('Edit client')}</title></svelte:head>

<div class="mx-auto max-w-2xl">
	<div class="flex items-center justify-between gap-3">
		<div>
			<h1 class="text-[1.75rem] leading-tight font-semibold text-gray-900">Edit client</h1>
			<p class="mt-1 text-sm text-gray-500">{data.client.name}</p>
		</div>
	</div>

	<div class="mt-6 rounded-lg border border-gray-200 bg-white p-6">
		<ClientForm
			action="?/update"
			{initial}
			submitLabel="Save changes"
			cancelHref="/clients/{data.client.id}"
		/>
	</div>
</div>
