<script lang="ts">
	import { titleFor } from '$lib/app';
	import Badge from '$lib/components/Badge.svelte';
	import ClientForm from '$lib/components/ClientForm.svelte';
	import FilterBar from '$lib/components/FilterBar.svelte';
	import Modal from '$lib/components/Modal.svelte';
	import { clientStatusMeta } from '$lib/utils/labels';
	import { formatMoney } from '$lib/utils/money';
	import { CLIENT_STATUSES } from '$lib/types';

	let { data } = $props();

	let showNewClient = $state(false);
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

<div class="mt-6">
	<FilterBar
		action="/clients"
		values={data.filters}
		search={{ label: 'Search clients', placeholder: 'Search by name, company, or email…' }}
		fields={[
			{
				kind: 'select',
				key: 'status',
				label: 'Status',
				anyLabel: 'All statuses',
				options: CLIENT_STATUSES.map((status) => ({
					value: status,
					label: clientStatusMeta(status).label
				}))
			}
		]}
	/>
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
		<div class="relative overflow-x-auto">
			<table class="min-w-full divide-y divide-gray-200">
				<thead>
					<tr class="text-left text-xs font-semibold tracking-wide text-gray-500 uppercase">
						<th scope="col" class="eyebrow px-4 py-3 text-left">Client</th>
						<th scope="col" class="eyebrow hidden px-4 py-3 text-left sm:table-cell">Projects</th>
						<th scope="col" class="eyebrow hidden px-4 py-3 text-left md:table-cell">
							Total value
						</th>
						<th scope="col" class="eyebrow px-4 py-3 text-left">Outstanding</th>
						<th scope="col" class="eyebrow hidden px-4 py-3 text-left sm:table-cell">Status</th>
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
									class="tap font-medium text-gray-900 hover:text-blue-600"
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
							<td class="num px-4 py-3 text-sm text-gray-900">
								{formatMoney(summary.outstandingCents)}
							</td>
							<td class="hidden px-4 py-3 sm:table-cell">
								<Badge label={meta.label} variant={meta.variant} />
							</td>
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
