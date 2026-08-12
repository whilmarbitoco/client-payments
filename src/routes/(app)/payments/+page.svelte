<script lang="ts">
	import { titleFor } from '$lib/app';
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import Badge from '$lib/components/Badge.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import StatCard from '$lib/components/StatCard.svelte';
	import { PAYMENT_METHODS, PAYMENT_TYPES } from '$lib/types';
	import { paymentMethodLabel, paymentStatusMeta, paymentTypeLabel } from '$lib/utils/labels';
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
		return `/payments${query ? `?${query}` : ''}`;
	}

	function apply(overrides: Record<string, string> = {}): void {
		goto(buildUrl({ page: '', ...overrides }), { keepFocus: true, noScroll: true });
	}

	const fieldClass = 'field';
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

<div class="mt-6 grid gap-4 sm:grid-cols-3">
	<StatCard label="Received" value={formatMoney(data.totals.receivedCents)} tone="positive" />
	<StatCard label="Refunded" value={formatMoney(data.totals.refundedCents)} tone="warning" />
	<StatCard label="Net collected" value={formatMoney(data.totals.netCents)} />
</div>

<form
	class="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
	onsubmit={(e) => {
		e.preventDefault();
		apply();
	}}
>
	<div class="lg:col-span-2">
		<label for="payment-search" class="sr-only">Search payments</label>
		<input
			id="payment-search"
			type="search"
			bind:value={filters.q}
			placeholder="Search reference, payer, project…"
			class={fieldClass}
		/>
	</div>

	<div>
		<label for="filter-project" class="sr-only">Project</label>
		<select
			id="filter-project"
			bind:value={filters.project}
			onchange={() => apply()}
			class={fieldClass}
		>
			<option value="">All projects</option>
			{#each data.projects as project}
				<option value={project.id}>{project.clientName} — {project.name}</option>
			{/each}
		</select>
	</div>

	<div>
		<label for="filter-method" class="sr-only">Method</label>
		<select
			id="filter-method"
			bind:value={filters.method}
			onchange={() => apply()}
			class={fieldClass}
		>
			<option value="">Any method</option>
			{#each PAYMENT_METHODS as method}
				<option value={method}>{paymentMethodLabel(method)}</option>
			{/each}
		</select>
	</div>

	<div>
		<label for="filter-type" class="sr-only">Type</label>
		<select id="filter-type" bind:value={filters.type} onchange={() => apply()} class={fieldClass}>
			<option value="">Any type</option>
			{#each PAYMENT_TYPES as type}
				<option value={type}>{paymentTypeLabel(type)}</option>
			{/each}
		</select>
	</div>

	<div>
		<label for="filter-from" class="block text-xs font-medium text-gray-500">From</label>
		<input id="filter-from" type="date" bind:value={filters.from} class={fieldClass} />
	</div>
	<div>
		<label for="filter-to" class="block text-xs font-medium text-gray-500">To</label>
		<input id="filter-to" type="date" bind:value={filters.to} class={fieldClass} />
	</div>
	<div class="flex gap-2">
		<div class="flex-1">
			<label for="filter-min" class="block text-xs font-medium text-gray-500">Min ₱</label>
			<input id="filter-min" inputmode="decimal" bind:value={filters.min} class={fieldClass} />
		</div>
		<div class="flex-1">
			<label for="filter-max" class="block text-xs font-medium text-gray-500">Max ₱</label>
			<input id="filter-max" inputmode="decimal" bind:value={filters.max} class={fieldClass} />
		</div>
	</div>

	<div class="flex items-end gap-2">
		<button type="submit" class="btn-primary btn-lg"> Apply </button>
		<a href="/payments" class="btn-quiet btn-lg"> Clear </a>
	</div>
</form>

<div class="mt-6 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
	{#if data.rows.length === 0}
		<EmptyState
			title="No payments found."
			description="Record payments from a project page, or clear your filters."
			actionLabel="Go to projects"
			actionHref="/projects"
		/>
	{:else}
		<div class="overflow-x-auto">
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
