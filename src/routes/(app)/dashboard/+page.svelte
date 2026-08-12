<script lang="ts">
	import { titleFor } from '$lib/app';
	import Badge from '$lib/components/Badge.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import SectionCard from '$lib/components/SectionCard.svelte';
	import StatCard from '$lib/components/StatCard.svelte';
	import Timeline from '$lib/components/Timeline.svelte';
	import { formatDate } from '$lib/utils/dates';
	import { formatMoney } from '$lib/utils/money';
	import {
		deliveryStatusMeta,
		paymentMethodLabel,
		paymentTypeLabel,
		scheduleStatusMeta
	} from '$lib/utils/labels';

	let { data } = $props();
	const d = $derived(data.dashboard);
</script>

<svelte:head><title>{titleFor('Dashboard')}</title></svelte:head>

<div class="flex flex-wrap items-center justify-between gap-3">
	<div>
		<h1 class="text-[1.75rem] leading-tight font-semibold text-gray-900">Dashboard</h1>
		<p class="mt-1 text-sm text-gray-500">
			What was agreed, what was paid, and what is still outstanding.
		</p>
	</div>
	<div class="flex gap-2">
		<a href="/clients/new" class="btn-quiet btn-lg"> New client </a>
		<a href="/projects/new" class="btn-primary btn-lg"> New project </a>
	</div>
</div>

{#if !d.hasProjects}
	<div class="mt-6 rounded-xl border border-gray-200 bg-white shadow-sm">
		<EmptyState
			title="No projects yet."
			description="Create a client, then add their first project to start tracking pricing, payments, and delivery."
			actionLabel={d.totals.totalClients > 0 ? 'Create project' : 'Create client'}
			actionHref={d.totals.totalClients > 0 ? '/projects/new' : '/clients/new'}
		/>
	</div>
{:else}
	<div class="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
		<StatCard label="Total project value" value={formatMoney(d.totals.totalValueCents)} />
		<StatCard label="Collected" value={formatMoney(d.totals.collectedCents)} tone="positive" />
		<StatCard
			label="Outstanding"
			value={formatMoney(d.totals.outstandingCents)}
			hint={d.oldestOverdueDays > 0 ? `Oldest ${d.oldestOverdueDays} days overdue` : ''}
			tone={d.totals.outstandingCents > 0 ? 'warning' : 'positive'}
		/>
		<StatCard
			label="Active projects"
			value={String(d.totals.activeProjects)}
			hint={d.totals.overdueProjects > 0 ? `${d.totals.overdueProjects} overdue` : 'None overdue'}
			tone={d.totals.overdueProjects > 0 ? 'danger' : 'neutral'}
			href="/projects?status=ACTIVE"
		/>
	</div>

	<div class="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
		{#if d.overdueProjects.length > 0}
			<SectionCard title="Overdue projects" description="Past their agreed delivery date.">
				{#snippet actions()}
					<a
						href="/projects?delivery=OVERDUE"
						class="tap text-sm font-medium text-blue-600 hover:text-blue-700"
					>
						{d.totals.overdueProjects > d.overdueProjects.length
							? `View all ${d.totals.overdueProjects}`
							: 'View all'}
					</a>
				{/snippet}
				<ul class="divide-y divide-gray-100">
					{#each d.overdueProjects as project}
						<li class="flex items-center justify-between gap-3 px-4 py-3">
							<div class="min-w-0">
								<a
									href="/projects/{project.id}"
									class="-my-1.5 block truncate py-1.5 font-medium text-gray-900 hover:text-blue-600"
								>
									{project.name}
								</a>
								<p class="truncate text-sm text-gray-500">{project.clientName}</p>
							</div>
							<div class="shrink-0 text-right">
								<Badge label={`${project.delivery.daysOverdue}d overdue`} variant="red" size="sm" />
								<p class="mt-1 text-xs text-gray-500">
									Due {formatDate(project.agreedDeliveryDate)}
								</p>
							</div>
						</li>
					{/each}
				</ul>
			</SectionCard>
		{/if}

		<SectionCard title="Upcoming deliveries" description="Projects still in flight.">
			{#snippet actions()}
				<a
					href="/projects?status=ACTIVE"
					class="tap text-sm font-medium text-blue-600 hover:text-blue-700"
				>
					View all
				</a>
			{/snippet}
			{#if d.upcomingDeliveries.length === 0}
				<EmptyState title="No upcoming deliveries." description="Nothing is currently scheduled." />
			{:else}
				<ul class="divide-y divide-gray-100">
					{#each d.upcomingDeliveries as project}
						{@const meta = deliveryStatusMeta(project.delivery.status)}
						<li class="flex items-center justify-between gap-3 px-4 py-3">
							<div class="min-w-0">
								<a
									href="/projects/{project.id}"
									class="-my-1.5 block truncate py-1.5 font-medium text-gray-900 hover:text-blue-600"
								>
									{project.name}
								</a>
								<p class="truncate text-sm text-gray-500">{project.clientName}</p>
							</div>
							<div class="shrink-0 text-right">
								<Badge label={meta.label} variant={meta.variant} size="sm" />
								<p class="mt-1 text-xs text-gray-500">
									{formatDate(project.agreedDeliveryDate)}
								</p>
							</div>
						</li>
					{/each}
				</ul>
			{/if}
		</SectionCard>

		<SectionCard title="Upcoming payments" description="From your payment schedules.">
			{#if d.upcomingPayments.length === 0}
				<EmptyState
					title="No scheduled payments."
					description="Add a payment schedule to a project to see what is due next."
				/>
			{:else}
				<ul class="divide-y divide-gray-100">
					{#each d.upcomingPayments as entry}
						{@const meta = scheduleStatusMeta(entry.status)}
						<li class="flex items-center justify-between gap-3 px-4 py-3">
							<div class="min-w-0">
								<a
									href="/projects/{entry.projectId}"
									class="-my-1.5 block truncate py-1.5 font-medium text-gray-900 hover:text-blue-600"
								>
									{entry.name}
								</a>
								<p class="truncate text-sm text-gray-500">
									{entry.projectName} · {entry.clientName}
								</p>
							</div>
							<div class="shrink-0 text-right">
								<p class="num font-medium text-gray-900">
									{formatMoney(entry.expectedCents - entry.allocatedCents)}
								</p>
								<p class="mt-1 flex items-center justify-end gap-2 text-xs text-gray-500">
									<Badge label={meta.label} variant={meta.variant} size="sm" />
									{formatDate(entry.dueDate)}
								</p>
							</div>
						</li>
					{/each}
				</ul>
			{/if}
		</SectionCard>

		<SectionCard title="Recent payments">
			{#snippet actions()}
				<a href="/payments" class="tap text-sm font-medium text-blue-600 hover:text-blue-700"
					>View all</a
				>
			{/snippet}
			{#if d.recentPayments.length === 0}
				<EmptyState title="No payments recorded yet." />
			{:else}
				<ul class="divide-y divide-gray-100">
					{#each d.recentPayments as row}
						<li class="flex items-center justify-between gap-3 px-4 py-3">
							<div class="min-w-0">
								<a
									href="/projects/{row.projectId}"
									class="-my-1.5 block truncate py-1.5 font-medium text-gray-900 hover:text-blue-600"
								>
									{row.projectName}
								</a>
								<p class="truncate text-sm text-gray-500">
									{paymentTypeLabel(row.payment.type)} · {paymentMethodLabel(row.payment.method)}
								</p>
							</div>
							<div class="shrink-0 text-right">
								<p
									class={`num font-medium ${
										row.payment.type === 'REFUND' ? 'text-amber-700' : 'text-gray-900'
									}`}
								>
									{row.payment.type === 'REFUND' ? '-' : ''}{formatMoney(row.payment.amountCents)}
								</p>
								<p class="mt-1 text-xs text-gray-500">{formatDate(row.payment.paymentDate)}</p>
							</div>
						</li>
					{/each}
				</ul>
			{/if}
		</SectionCard>

		<SectionCard title="Recent activity" description="Across every project.">
			{#if d.recentActivity.length === 0}
				<EmptyState title="Nothing has happened yet." />
			{:else}
				<div class="p-4 md:p-5">
					<Timeline
						events={d.recentActivity.map((event) => ({
							eventType: event.eventType,
							description: `${event.projectName}: ${event.description}`,
							createdAt: event.createdAt
						}))}
						timeZone={data.timeZone}
					/>
				</div>
			{/if}
		</SectionCard>
	</div>
{/if}
