<script lang="ts">
	import Badge from '$lib/components/Badge.svelte';
	import SectionCard from '$lib/components/SectionCard.svelte';
	import StatCard from '$lib/components/StatCard.svelte';
	import { formatDateTime } from '$lib/utils/dates';
	import { formatMoney } from '$lib/utils/money';
	import { formatBytes } from '$lib/utils/bytes';

	let { data } = $props();
	const o = $derived(data.overview);
</script>

<div>
	<h1 class="text-[1.75rem] leading-tight font-semibold text-gray-900">Instance overview</h1>
	<p class="mt-1 text-sm text-gray-500">
		Every account on this deployment, in aggregate. No client or project detail is shown here.
	</p>
</div>

<div class="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
	<StatCard
		label="Accounts"
		value={String(o.accounts.total)}
		hint={`${o.accounts.active} active`}
	/>
	<StatCard
		label="Suspended"
		value={String(o.accounts.suspended)}
		tone={o.accounts.suspended > 0 ? 'warning' : 'neutral'}
	/>
	<StatCard label="New in 30 days" value={String(o.accounts.newLast30Days)} />
	<StatCard
		label="Projects"
		value={String(o.totals.projects)}
		hint={`${o.totals.activeProjects} active`}
	/>
</div>

<div class="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
	<StatCard label="Tracked value" value={formatMoney(o.totals.trackedValueCents)} />
	<StatCard label="Collected" value={formatMoney(o.totals.collectedCents)} tone="positive" />
	<StatCard
		label="Outstanding"
		value={formatMoney(o.totals.outstandingCents)}
		tone={o.totals.outstandingCents > 0 ? 'warning' : 'neutral'}
	/>
	<StatCard
		label="Storage"
		value={formatBytes(o.totals.storageBytes)}
		hint={`${o.totals.files} files`}
	/>
</div>

<div class="mt-5">
	<SectionCard title="Recent signups" description="The ten newest accounts.">
		{#snippet actions()}
			<a href="/admin/accounts" class="btn-quiet">All accounts</a>
		{/snippet}
		{#if o.recentSignups.length === 0}
			<p class="px-4 py-6 text-sm text-gray-500 md:px-5">No accounts yet.</p>
		{:else}
			<div class="relative overflow-x-auto">
				<table class="min-w-full divide-y divide-gray-200">
					<thead>
						<tr>
							<th scope="col" class="eyebrow px-4 py-3 text-left">Account</th>
							<th scope="col" class="eyebrow hidden px-4 py-3 text-left sm:table-cell">Signed up</th
							>
							<th scope="col" class="eyebrow px-4 py-3 text-right">Status</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-gray-100">
						{#each o.recentSignups as signup}
							<tr class="hover:bg-gray-50">
								<th scope="row" class="px-4 py-3 text-left font-normal">
									<a
										href="/admin/accounts/{signup.id}"
										class="tap font-medium text-gray-900 hover:text-blue-600"
									>
										{signup.name}
									</a>
									<p class="max-w-[11rem] truncate text-sm text-gray-500 sm:max-w-none">
										{signup.email}
									</p>
								</th>
								<td class="num hidden px-4 py-3 text-left text-sm text-gray-600 sm:table-cell">
									{formatDateTime(signup.createdAt, data.timeZone)}
								</td>
								<td class="px-4 py-3 text-right">
									{#if signup.suspendedAt}
										<Badge label="Suspended" variant="red" size="sm" />
									{:else}
										<Badge label="Active" variant="green" size="sm" />
									{/if}
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	</SectionCard>
</div>
