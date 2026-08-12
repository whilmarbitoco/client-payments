<script lang="ts">
	import { titleFor } from '$lib/app';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import Badge from '$lib/components/Badge.svelte';
	import ClientForm from '$lib/components/ClientForm.svelte';
	import Modal from '$lib/components/Modal.svelte';
	import { clientStatusMeta } from '$lib/utils/labels';
	import { formatMoney } from '$lib/utils/money';
	import type { ClientStatus } from '$lib/types';

	let { data } = $props();

	let showNewClient = $state(false);

	const statuses: { value: ClientStatus | ''; label: string }[] = [
		{ value: '', label: 'All statuses' },
		{ value: 'ACTIVE', label: 'Active' },
		{ value: 'ARCHIVED', label: 'Archived' }
	];

	function applyQuery(): void {
		const params = new URLSearchParams();
		const search = page.url.searchParams.get('q');
		if (search) params.set('q', search);
		const status = page.url.searchParams.get('status');
		if (status) params.set('status', status);
		goto(`/clients${params.toString() ? `?${params.toString()}` : ''}`, {
			keepFocus: true,
			noScroll: true
		});
	}

	function applyStatus(value: string): void {
		const params = new URLSearchParams();
		const search = page.url.searchParams.get('q');
		if (search) params.set('q', search);
		if (value) params.set('status', value);
		goto(`/clients${params.toString() ? `?${params.toString()}` : ''}`);
	}
</script>

<svelte:head><title>{titleFor('Clients')}</title></svelte:head>

<div class="flex flex-wrap items-center justify-between gap-3">
	<div>
		<h1 class="text-[1.75rem] leading-tight font-semibold text-gray-900">Clients</h1>
		<p class="mt-1 text-sm text-gray-500">Manage your clients and their projects.</p>
	</div>
	<a
		href="/clients/new"
		onclick={(e) => {
			e.preventDefault();
			showNewClient = true;
		}}
		class="btn-primary btn-lg"
	>
		New client
	</a>
</div>

<div class="mt-6 flex flex-col gap-3 sm:flex-row">
	<form method="GET" action="/clients" class="flex-1">
		<label for="client-search" class="sr-only">Search clients</label>
		<input
			id="client-search"
			name="q"
			type="search"
			value={data.search}
			placeholder="Search by name, company, or email…"
			class="field w-full"
		/>
	</form>
	<select
		aria-label="Filter by status"
		value={data.status ?? ''}
		onchange={(e) => applyStatus(e.currentTarget.value)}
		class="field"
	>
		{#each statuses as s}
			<option value={s.value}>{s.label}</option>
		{/each}
	</select>
	<button type="button" onclick={() => applyQuery()} class="btn-quiet btn-lg"> Search </button>
</div>

<div class="mt-6 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
	{#if data.clients.length === 0}
		<div class="px-6 py-16 text-center">
			<p class="text-lg font-semibold text-gray-900">No clients yet.</p>
			<p class="mt-1 text-sm text-gray-500">Create your first client to start tracking projects.</p>
			<a
				href="/clients/new"
				onclick={(e) => {
					e.preventDefault();
					showNewClient = true;
				}}
				class="btn-primary btn-lg mt-4 inline-block"
			>
				Create client
			</a>
		</div>
	{:else}
		<!-- The table scrolls inside its own box rather than widening the page. -->
		<div class="overflow-x-auto">
			<table class="min-w-full divide-y divide-gray-200">
				<thead>
					<tr class="text-left text-xs font-semibold tracking-wide text-gray-500 uppercase">
						<th scope="col" class="eyebrow px-4 py-3 text-left">Client</th>
						<th scope="col" class="eyebrow hidden px-4 py-3 text-left sm:table-cell">Projects</th>
						<th scope="col" class="eyebrow hidden px-4 py-3 text-left md:table-cell">
							Total value
						</th>
						<th scope="col" class="eyebrow hidden px-4 py-3 text-left lg:table-cell">
							Outstanding
						</th>
						<th scope="col" class="eyebrow px-4 py-3 text-left">Status</th>
					</tr>
				</thead>
				<tbody class="divide-y divide-gray-200">
					{#each data.clients as { client, summary }}
						{@const meta = clientStatusMeta(client.status)}
						<tr class="hover:bg-gray-50">
							<!-- The client names the row, so it is the row's header cell. -->
							<th scope="row" class="px-4 py-3 text-left font-normal">
								<a
									href="/clients/{client.id}"
									class="font-medium text-gray-900 hover:text-blue-600"
								>
									{client.name}
								</a>
								{#if client.company}
									<p class="text-sm text-gray-500">{client.company}</p>
								{/if}
							</th>
							<td class="hidden px-4 py-3 text-sm text-gray-600 sm:table-cell">
								{summary.totalProjects}
							</td>
							<td class="hidden px-4 py-3 text-sm text-gray-900 md:table-cell">
								{formatMoney(summary.totalValueCents)}
							</td>
							<td class="hidden px-4 py-3 text-sm text-gray-900 lg:table-cell">
								{formatMoney(summary.outstandingCents)}
							</td>
							<td class="px-4 py-3"><Badge label={meta.label} variant={meta.variant} /></td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</div>

<Modal
	bind:open={showNewClient}
	title="New client"
	description="Add a client to start tracking projects and payments."
>
	<ClientForm
		action="/clients/new?/create"
		submitLabel="Create client"
		onCancel={() => (showNewClient = false)}
		onDone={() => (showNewClient = false)}
	/>
</Modal>
