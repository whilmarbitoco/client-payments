<script lang="ts">
	import { titleFor } from '$lib/app';
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import Badge from '$lib/components/Badge.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import { DELIVERY_STATUSES, PAYMENT_STATUSES, PROJECT_STATUSES } from '$lib/types';
	import {
		collectionNote,
		derivedPaymentStatusMeta,
		deliveryStatusMeta,
		projectStatusMeta
	} from '$lib/utils/labels';
	import { formatDate } from '$lib/utils/dates';
	import { formatMoney } from '$lib/utils/money';

	let { data } = $props();

	// Seeded from the URL on first render, then kept in sync as the user navigates.
	let filters = $state(untrack(() => ({ ...data.filters })));
	$effect(() => {
		filters = { ...data.filters };
	});

	function buildUrl(overrides: Record<string, string> = {}): string {
		const merged = { ...filters, ...overrides };
		const params = new URLSearchParams();
		for (const [key, value] of Object.entries(merged)) {
			if (value) params.set(key, value);
		}
		const query = params.toString();
		return `/projects${query ? `?${query}` : ''}`;
	}

	function apply(overrides: Record<string, string> = {}): void {
		goto(buildUrl({ page: '', ...overrides }), { keepFocus: true, noScroll: true });
	}

	const selectClass = 'field';
</script>

<svelte:head><title>{titleFor('Projects')}</title></svelte:head>

<div class="flex flex-wrap items-center justify-between gap-3">
	<div>
		<h1 class="text-[1.75rem] leading-tight font-semibold text-gray-900">Projects</h1>
		<p class="mt-1 text-sm text-gray-500">
			{data.total}
			{data.total === 1 ? 'project' : 'projects'}
		</p>
	</div>
	<a href="/projects/new" class="btn-primary btn-lg"> New project </a>
</div>

<form
	class="mt-6 flex flex-wrap gap-3"
	onsubmit={(e) => {
		e.preventDefault();
		apply();
	}}
>
	<div class="min-w-48 flex-1">
		<label for="project-search" class="sr-only">Search projects</label>
		<input
			id="project-search"
			type="search"
			bind:value={filters.q}
			placeholder="Search projects…"
			class="field w-full"
		/>
	</div>

	<label class="sr-only" for="filter-client">Client</label>
	<select
		id="filter-client"
		bind:value={filters.client}
		onchange={() => apply()}
		class={selectClass}
	>
		<option value="">All clients</option>
		{#each data.clients as client}
			<option value={client.id}>{client.name}</option>
		{/each}
	</select>

	<label class="sr-only" for="filter-status">Project status</label>
	<select
		id="filter-status"
		bind:value={filters.status}
		onchange={() => apply()}
		class={selectClass}
	>
		<option value="">Any status</option>
		{#each PROJECT_STATUSES as status}
			<option value={status}>{projectStatusMeta(status).label}</option>
		{/each}
	</select>

	<label class="sr-only" for="filter-delivery">Delivery status</label>
	<select
		id="filter-delivery"
		bind:value={filters.delivery}
		onchange={() => apply()}
		class={selectClass}
	>
		<option value="">Any delivery</option>
		{#each DELIVERY_STATUSES as status}
			<option value={status}>{deliveryStatusMeta(status).label}</option>
		{/each}
	</select>

	<label class="sr-only" for="filter-payment">Payment status</label>
	<select
		id="filter-payment"
		bind:value={filters.payment}
		onchange={() => apply()}
		class={selectClass}
	>
		<option value="">Any payment</option>
		{#each PAYMENT_STATUSES as status}
			<option value={status}>{derivedPaymentStatusMeta(status).label}</option>
		{/each}
	</select>

	<button type="submit" class="btn-quiet btn-lg"> Search </button>
</form>

<div class="mt-6 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
	{#if data.projects.length === 0}
		<EmptyState
			title="No projects found."
			description={data.filters.q || data.filters.client || data.filters.status
				? 'Try clearing the filters, or create a new project.'
				: 'Create your first project to start tracking pricing, payments, and delivery.'}
			actionLabel="Create project"
			actionHref="/projects/new"
		/>
	{:else}
		<div class="overflow-x-auto">
			<table class="min-w-full divide-y divide-gray-200">
				<thead>
					<tr class="text-left text-xs font-semibold tracking-wide text-gray-500 uppercase">
						<th scope="col" class="eyebrow px-4 py-3 text-left">Project</th>
						<th scope="col" class="eyebrow px-4 py-3 text-left">Status</th>
						<th scope="col" class="eyebrow hidden px-4 py-3 text-left md:table-cell">Delivery</th>
						<th scope="col" class="eyebrow px-4 py-3 text-right">Total</th>
						<th scope="col" class="eyebrow hidden px-4 py-3 text-right sm:table-cell">Paid</th>
						<th scope="col" class="eyebrow px-4 py-3 text-right">Balance</th>
					</tr>
				</thead>
				<tbody class="divide-y divide-gray-100">
					{#each data.projects as project}
						{@const status = projectStatusMeta(project.status)}
						{@const delivery = deliveryStatusMeta(project.delivery.status)}
						{@const payment = derivedPaymentStatusMeta(project.financials.paymentStatus)}
						<tr class="hover:bg-gray-50">
							<!-- The project names the row, so it is the row's header cell. -->
							<th scope="row" class="px-4 py-3 text-left font-normal">
								<a
									href="/projects/{project.id}"
									class="font-medium text-gray-900 hover:text-blue-600"
								>
									{project.name}
								</a>
								<p class="text-sm text-gray-500">
									<a href="/clients/{project.client.id}" class="hover:text-blue-600">
										{project.client.name}
									</a>
								</p>
							</th>
							<td class="px-4 py-3">
								<Badge label={status.label} variant={status.variant} size="sm" />
							</td>
							<td class="hidden px-4 py-3 md:table-cell">
								<Badge label={delivery.label} variant={delivery.variant} size="sm" />
								{#if project.agreedDeliveryDate}
									<p class="mt-1 text-xs text-gray-500">
										{formatDate(project.agreedDeliveryDate)}
									</p>
								{/if}
							</td>
							<td class="num px-4 py-3 text-right text-sm text-gray-900">
								{formatMoney(project.financials.totalCents)}
							</td>
							<td class="num hidden px-4 py-3 text-right text-sm text-gray-600 sm:table-cell">
								{formatMoney(project.financials.netPaidCents)}
							</td>
							<td class="px-4 py-3 text-right">
								<p class="num text-sm font-medium text-gray-900">
									{formatMoney(project.financials.outstandingCents)}
								</p>
								<Badge label={payment.label} variant={payment.variant} size="sm" />
								{#if collectionNote(project.collection)}
									<p
										class={`mt-1 text-xs ${
											project.collection.urgency === 'OVERDUE' ? 'text-red-700' : 'text-amber-700'
										}`}
									>
										{collectionNote(project.collection)}
									</p>
								{/if}
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</div>

{#if data.pageCount > 1}
	<nav class="mt-4 flex flex-wrap items-center justify-between gap-3" aria-label="Pagination">
		<p class="text-sm text-gray-600">
			Page {data.page} of {data.pageCount}
		</p>
		<div class="flex gap-2">
			<!-- `pointer-events-none` only stops the mouse; without `tabindex` a keyboard
			     user could still tab to a spent link and page past the last result. -->
			<a
				href={buildUrl({ page: String(data.page - 1) })}
				aria-disabled={data.page <= 1}
				tabindex={data.page <= 1 ? -1 : undefined}
				class={`rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium ${
					data.page <= 1 ? 'pointer-events-none text-gray-400' : 'text-gray-700 hover:bg-gray-50'
				}`}
			>
				Previous
			</a>
			<a
				href={buildUrl({ page: String(data.page + 1) })}
				aria-disabled={data.page >= data.pageCount}
				tabindex={data.page >= data.pageCount ? -1 : undefined}
				class={`rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium ${
					data.page >= data.pageCount
						? 'pointer-events-none text-gray-400'
						: 'text-gray-700 hover:bg-gray-50'
				}`}
			>
				Next
			</a>
		</div>
	</nav>
{/if}
