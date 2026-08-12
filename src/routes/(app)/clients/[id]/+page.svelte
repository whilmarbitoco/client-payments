<script lang="ts">
	import { titleFor } from '$lib/app';
	import Badge from '$lib/components/Badge.svelte';
	import ClientForm from '$lib/components/ClientForm.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import SectionCard from '$lib/components/SectionCard.svelte';
	import Timeline from '$lib/components/Timeline.svelte';
	import Modal from '$lib/components/Modal.svelte';
	import { confirmDialog } from '$lib/stores/confirm';
	import { clientStatusMeta, deliveryStatusMeta, projectStatusMeta } from '$lib/utils/labels';
	import { formatMoney } from '$lib/utils/money';
	import { formatDate, formatDateTime } from '$lib/utils/dates';

	let { data } = $props();

	let showEditClient = $state(false);

	const { client, summary, projects, recentActivity, timeZone } = $derived(data);
	const statusMeta = $derived(clientStatusMeta(client.status));

	async function confirmArchive(): Promise<void> {
		const ok = await confirmDialog({
			title: 'Archive this client?',
			message:
				'The client will be hidden from the active client list. Projects and payments are kept.',
			confirmLabel: 'Archive',
			danger: true
		});
		if (ok) {
			const form = document.querySelector<HTMLFormElement>('#archive-client');
			form?.requestSubmit();
		}
	}

	async function confirmRestore(): Promise<void> {
		const ok = await confirmDialog({
			title: 'Restore this client?',
			message: 'The client will become active again.'
		});
		if (ok) {
			const form = document.querySelector<HTMLFormElement>('#restore-client');
			form?.requestSubmit();
		}
	}
</script>

<svelte:head><title>{titleFor(client.name)}</title></svelte:head>

<div class="flex flex-wrap items-start justify-between gap-4">
	<div>
		<div class="flex flex-wrap items-center gap-3">
			<h1 class="text-[1.75rem] leading-tight font-semibold text-gray-900">{client.name}</h1>
			<Badge label={statusMeta.label} variant={statusMeta.variant} />
		</div>
		{#if client.company}
			<p class="mt-1 text-sm text-gray-500">{client.company}</p>
		{/if}
	</div>
	<div class="flex flex-wrap gap-2">
		<a href="/projects/new?client={client.id}" class="btn-primary btn-lg"> New project </a>
		<a
			href="/clients/{client.id}/edit"
			onclick={(e) => {
				e.preventDefault();
				showEditClient = true;
			}}
			class="btn-quiet btn-lg"
		>
			Edit client
		</a>
		{#if client.status === 'ACTIVE'}
			<button type="button" onclick={confirmArchive} class="btn-danger btn-lg"> Archive </button>
		{:else}
			<button type="button" onclick={confirmRestore} class="btn-quiet btn-lg"> Restore </button>
		{/if}
	</div>
</div>

<form id="archive-client" method="POST" action="?/archive" class="hidden" aria-hidden="true">
	<button type="submit">Archive</button>
</form>
<form id="restore-client" method="POST" action="?/restore" class="hidden" aria-hidden="true">
	<button type="submit">Restore</button>
</form>

{#if client.notes}
	<p class="mt-4 rounded-lg border border-gray-200 bg-white px-4 py-3 text-sm text-gray-600">
		{client.notes}
	</p>
{/if}

<div class="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
	<div class="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
		<p class="text-xs font-semibold tracking-wide text-gray-500 uppercase">Total value</p>
		<p class="mt-1 text-xl font-bold break-words text-gray-900">
			{formatMoney(summary.totalValueCents)}
		</p>
	</div>
	<div class="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
		<p class="text-xs font-semibold tracking-wide text-gray-500 uppercase">Total paid</p>
		<p class="mt-1 text-xl font-bold break-words text-green-600">
			{formatMoney(summary.totalPaidCents)}
		</p>
	</div>
	<div class="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
		<p class="text-xs font-semibold tracking-wide text-gray-500 uppercase">Outstanding</p>
		<p class="mt-1 text-xl font-bold break-words text-amber-600">
			{formatMoney(summary.outstandingCents)}
		</p>
	</div>
	<div class="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
		<p class="text-xs font-semibold tracking-wide text-gray-500 uppercase">Active projects</p>
		<p class="mt-1 text-xl font-bold break-words text-gray-900">{summary.activeProjects}</p>
	</div>
	<div class="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
		<p class="text-xs font-semibold tracking-wide text-gray-500 uppercase">Completed</p>
		<p class="mt-1 text-xl font-bold break-words text-gray-900">{summary.completedProjects}</p>
	</div>
</div>

<div class="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
	<div class="lg:col-span-2">
		<div class="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
			<div class="border-b border-gray-200 px-4 py-3">
				<h2 class="font-semibold text-gray-900">Projects</h2>
			</div>
			{#if projects.length === 0}
				<div class="px-6 py-12 text-center">
					<p class="text-sm font-medium text-gray-900">No projects yet.</p>
					<p class="mt-1 text-sm text-gray-500">Create a project for this client.</p>
					<a href="/projects/new?client={client.id}" class="btn-primary btn-lg mt-4 inline-block">
						Create project
					</a>
				</div>
			{:else}
				<ul class="divide-y divide-gray-100">
					{#each projects as project}
						{@const pmeta = projectStatusMeta(project.status)}
						{@const dmeta = deliveryStatusMeta(project.delivery.status)}
						<li class="px-4 py-4">
							<div class="flex flex-wrap items-center justify-between gap-2">
								<a
									href="/projects/{project.id}"
									class="tap font-medium text-gray-900 hover:text-blue-600"
								>
									{project.name}
								</a>
								<div class="flex items-center gap-2">
									<Badge label={pmeta.label} variant={pmeta.variant} />
									<Badge label={dmeta.label} variant={dmeta.variant} size="sm" />
								</div>
							</div>
							<div class="mt-2 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
								<div>
									<p class="text-xs text-gray-500">Total</p>
									<p class="font-medium text-gray-900">
										{formatMoney(project.financials.totalCents)}
									</p>
								</div>
								<div>
									<p class="text-xs text-gray-500">Paid</p>
									<p class="font-medium text-green-600">
										{formatMoney(project.financials.netPaidCents)}
									</p>
								</div>
								<div>
									<p class="text-xs text-gray-500">Balance</p>
									<p class="font-medium text-amber-600">
										{formatMoney(project.financials.outstandingCents)}
									</p>
								</div>
								<div>
									<p class="text-xs text-gray-500">Due</p>
									<p class="font-medium text-gray-900">{formatDate(project.agreedDeliveryDate)}</p>
								</div>
							</div>
						</li>
					{/each}
				</ul>
			{/if}
		</div>
	</div>

	<div class="space-y-6">
		<div class="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
			<div class="border-b border-gray-200 px-4 py-3">
				<h2 class="font-semibold text-gray-900">Contact</h2>
			</div>
			<dl class="space-y-3 px-4 py-4 text-sm">
				<div class="flex justify-between gap-3">
					<dt class="text-gray-500">Email</dt>
					<dd class="min-w-0 text-right break-words text-gray-900">
						{#if client.email}<a href="mailto:{client.email}" class="tap hover:text-blue-600"
								>{client.email}</a
							>{:else}—{/if}
					</dd>
				</div>
				<div class="flex justify-between gap-3">
					<dt class="text-gray-500">Phone</dt>
					<dd class="text-right text-gray-900">{client.phone ?? '—'}</dd>
				</div>
				<div class="flex justify-between gap-3">
					<dt class="text-gray-500">Address</dt>
					<dd class="text-right text-gray-900">{client.address ?? '—'}</dd>
				</div>
				<div class="flex justify-between gap-3">
					<dt class="text-gray-500">Added</dt>
					<dd class="text-right text-gray-900">
						{formatDate(client.createdAt.toISOString().slice(0, 10))}
					</dd>
				</div>
			</dl>
		</div>

		<SectionCard title="Recent activity">
			{#if recentActivity.length === 0}
				<EmptyState
					title="No activity yet."
					description="Payments, milestones and status changes show up here."
				/>
			{:else}
				<div class="p-4">
					<Timeline
						events={recentActivity.map((event) => ({
							eventType: event.eventType,
							description: `${event.projectName}: ${event.description}`,
							createdAt: event.createdAt
						}))}
						{timeZone}
					/>
				</div>
			{/if}
		</SectionCard>
	</div>
</div>

<Modal bind:open={showEditClient} title="Edit client" description={client.name}>
	<ClientForm
		action="/clients/{client.id}/edit?/update"
		initial={{
			name: client.name,
			company: client.company ?? '',
			email: client.email ?? '',
			phone: client.phone ?? '',
			address: client.address ?? '',
			notes: client.notes ?? ''
		}}
		submitLabel="Save changes"
		onCancel={() => (showEditClient = false)}
		onDone={() => (showEditClient = false)}
	/>
</Modal>
