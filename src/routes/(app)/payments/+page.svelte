<script lang="ts">
	import { titleFor } from '$lib/app';
	import { page } from '$app/state';
	import Badge from '$lib/components/Badge.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import FilterBar from '$lib/components/FilterBar.svelte';
	import StatCard from '$lib/components/StatCard.svelte';
	import { PAYMENT_METHODS, PAYMENT_TYPES } from '$lib/types';
	import { paymentMethodLabel, paymentStatusMeta, paymentTypeLabel } from '$lib/utils/labels';
	import { formatDate } from '$lib/utils/dates';
	import { formatMoney } from '$lib/utils/money';
	import { buildQueryUrl } from '$lib/utils/query';

	let { data } = $props();

	// Seeded from the URL on first render, then kept in sync as the user navigates.
	const buildUrl = (overrides: Record<string, string> = {}) =>
		buildQueryUrl('/payments', page.url.searchParams, overrides);
</script>

<svelte:head><title>{titleFor('Payments')}</title></svelte:head>

<div class="flex flex-wrap items-center justify-between gap-3">
	<div>
		<h1 class="text-[1.75rem] leading-tight font-semibold text-gray-900">Payments</h1>
		<p class="mt-1 text-sm text-gray-500">
			{data.total}
			{data.total === 1 ? 'payment' : 'payments'} matching your filters
		</p>
	</div>
</div>

<div class="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
	<StatCard label="Received" value={formatMoney(data.totals.receivedCents)} tone="positive" />
	<StatCard label="Refunded" value={formatMoney(data.totals.refundedCents)} tone="warning" />
	<StatCard label="Net collected" value={formatMoney(data.totals.netCents)} />
</div>

<div class="mt-6">
	<FilterBar
		action="/payments"
		values={data.filters}
		search={{ label: 'Search payments', placeholder: 'Search reference, payer, project…' }}
		fields={[
			{
				kind: 'select',
				key: 'project',
				label: 'Project',
				anyLabel: 'All projects',
				options: data.projects.map((project) => ({
					value: project.id,
					label: `${project.clientName} — ${project.name}`
				}))
			},
			{
				kind: 'select',
				key: 'method',
				label: 'Method',
				anyLabel: 'Any method',
				options: PAYMENT_METHODS.map((method) => ({
					value: method,
					label: paymentMethodLabel(method)
				}))
			},
			{
				kind: 'select',
				key: 'type',
				label: 'Type',
				anyLabel: 'Any type',
				options: PAYMENT_TYPES.map((type) => ({ value: type, label: paymentTypeLabel(type) }))
			},
			{ kind: 'range', keys: ['from', 'to'], label: 'Date', input: 'date' },
			{ kind: 'range', keys: ['min', 'max'], label: 'Amount', input: 'amount' }
		]}
	/>
</div>

<div class="mt-6 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
	{#if data.rows.length === 0}
		<EmptyState
			title="No payments found."
			description="Record payments from a project page, or clear your filters."
			actionLabel="Go to projects"
			actionHref="/projects"
		/>
	{:else}
		<div class="relative overflow-x-auto">
			<table class="min-w-full divide-y divide-gray-200 text-sm">
				<thead
					class="bg-gray-50 text-left text-xs font-semibold tracking-wide text-gray-500 uppercase"
				>
					<tr>
						<th scope="col" class="eyebrow px-4 py-3 text-left">Date</th>
						<th scope="col" class="eyebrow px-4 py-3 text-left">Project</th>
						<th scope="col" class="eyebrow hidden px-4 py-3 text-left md:table-cell">Type</th>
						<th scope="col" class="eyebrow hidden px-4 py-3 text-left lg:table-cell">Reference</th>
						<th scope="col" class="eyebrow px-4 py-3 text-right">Amount</th>
					</tr>
				</thead>
				<tbody class="divide-y divide-gray-100">
					{#each data.rows as row}
						{@const record = paymentStatusMeta(row.payment.status)}
						<tr class="hover:bg-gray-50" class:opacity-60={row.payment.status === 'VOIDED'}>
							<td class="px-4 py-3 whitespace-nowrap text-gray-600">
								{formatDate(row.payment.paymentDate)}
							</td>
							<!-- The project names the row, so it is the row's header cell. -->
							<th scope="row" class="px-4 py-3 text-left font-normal">
								<a
									href="/projects/{row.projectId}#payments"
									class="font-medium text-gray-900 hover:text-blue-600"
								>
									{row.projectName}
								</a>
								<p class="text-xs text-gray-500">{row.clientName}</p>
							</th>
							<td class="hidden px-4 py-3 md:table-cell">
								<p class="text-gray-900">{paymentTypeLabel(row.payment.type)}</p>
								<p class="text-xs text-gray-500">{paymentMethodLabel(row.payment.method)}</p>
							</td>
							<td class="hidden px-4 py-3 text-gray-600 lg:table-cell">
								{row.payment.reference ?? '—'}
								{#if row.payment.payerName}
									<p class="text-xs text-gray-500">{row.payment.payerName}</p>
								{/if}
							</td>
							<td class="px-4 py-3 text-right">
								<p
									class={`num font-medium ${
										row.payment.type === 'REFUND' ? 'text-amber-700' : 'text-gray-900'
									}`}
								>
									{row.payment.type === 'REFUND' ? '-' : ''}{formatMoney(row.payment.amountCents)}
								</p>
								{#if row.payment.status === 'VOIDED'}
									<Badge label={record.label} variant={record.variant} size="sm" />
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
		<p class="text-sm text-gray-600">Page {data.page} of {data.pageCount}</p>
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
