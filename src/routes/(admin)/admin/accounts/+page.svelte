<script lang="ts">
	import Badge from '$lib/components/Badge.svelte';
	import FilterBar from '$lib/components/FilterBar.svelte';
	import { formatDateTime } from '$lib/utils/dates';
	import { formatMoney } from '$lib/utils/money';
	import { formatBytes } from '$lib/utils/bytes';

	let { data } = $props();

	const providerLabels: Record<string, string> = {
		credential: 'Password',
		google: 'Google'
	};

	function providerLabel(providers: string[]): string {
		if (providers.length === 0) return '—';
		return providers.map((id) => providerLabels[id] ?? id).join(', ');
	}
</script>

<div>
	<h1 class="text-[1.75rem] leading-tight font-semibold text-gray-900">Accounts</h1>
	<p class="mt-1 text-sm text-gray-500">
		{data.accounts.length}
		{data.accounts.length === 1 ? 'account' : 'accounts'} matching your filters.
	</p>
</div>

<div class="mt-6">
	<FilterBar
		action="/admin/accounts"
		values={data.filters}
		search={{ label: 'Search accounts', placeholder: 'Search by name or email…' }}
		fields={[
			{
				kind: 'select',
				key: 'status',
				label: 'Status',
				anyLabel: 'All accounts',
				options: [
					{ value: 'active', label: 'Active' },
					{ value: 'suspended', label: 'Suspended' }
				]
			}
		]}
	/>
</div>

<div class="mt-6 overflow-hidden rounded-xl border border-gray-200 bg-white">
	{#if data.accounts.length === 0}
		<p class="px-6 py-16 text-center text-sm text-gray-500">No accounts match those filters.</p>
	{:else}
		<div class="relative overflow-x-auto">
			<table class="min-w-full divide-y divide-gray-200">
				<thead>
					<tr>
						<th scope="col" class="eyebrow px-4 py-3 text-left">Account</th>
						<th scope="col" class="eyebrow hidden px-4 py-3 text-left lg:table-cell">Sign-in</th>
						<th scope="col" class="eyebrow hidden px-4 py-3 text-left md:table-cell">Signed up</th>
						<th scope="col" class="eyebrow hidden px-4 py-3 text-right sm:table-cell">Projects</th>
						<th scope="col" class="eyebrow hidden px-4 py-3 text-right lg:table-cell">Storage</th>
						<th scope="col" class="eyebrow px-4 py-3 text-right">Tracked</th>
					</tr>
				</thead>
				<tbody class="divide-y divide-gray-100">
					{#each data.accounts as row}
						<tr class="hover:bg-gray-50">
							<th scope="row" class="px-4 py-3 text-left font-normal">
								<a
									href="/admin/accounts/{row.id}"
									class="tap font-medium text-gray-900 hover:text-blue-600"
								>
									{row.name}
								</a>
								<!--
								A long email would otherwise set the column's width and push the
								money column off a phone screen. Capped until there is room.
							-->
								<p class="max-w-[11rem] truncate text-sm text-gray-500 sm:max-w-none">
									{row.email}
								</p>
								{#if row.suspendedAt}
									<span class="mt-1 inline-block">
										<Badge label="Suspended" variant="red" size="sm" />
									</span>
								{/if}
							</th>
							<td class="hidden px-4 py-3 text-sm text-gray-600 lg:table-cell">
								{providerLabel(row.providers)}
							</td>
							<td class="num hidden px-4 py-3 text-sm text-gray-600 md:table-cell">
								{formatDateTime(row.createdAt, data.timeZone)}
							</td>
							<td class="num hidden px-4 py-3 text-right text-sm text-gray-900 sm:table-cell">
								{row.stats.projects}
							</td>
							<td class="num hidden px-4 py-3 text-right text-sm text-gray-600 lg:table-cell">
								{formatBytes(row.stats.storageBytes)}
							</td>
							<td class="px-4 py-3 text-right">
								<p class="num text-sm font-medium text-gray-900">
									{formatMoney(row.stats.trackedValueCents)}
								</p>
								{#if row.stats.outstandingCents > 0}
									<p class="num mt-0.5 text-xs text-amber-700">
										{formatMoney(row.stats.outstandingCents)} out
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
