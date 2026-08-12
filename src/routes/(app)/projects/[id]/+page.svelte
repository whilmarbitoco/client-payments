<script lang="ts">
	import { titleFor } from '$lib/app';
	import Badge from '$lib/components/Badge.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import FinancialSummary from '$lib/components/FinancialSummary.svelte';
	import Modal from '$lib/components/Modal.svelte';
	import PaymentForm from '$lib/components/PaymentForm.svelte';
	import ProgressBar from '$lib/components/ProgressBar.svelte';
	import ProjectForm from '$lib/components/ProjectForm.svelte';
	import SectionCard from '$lib/components/SectionCard.svelte';
	import Timeline from '$lib/components/Timeline.svelte';
	import { confirmSubmit } from '$lib/utils/confirm-action';
	import { enhanceFeedback } from '$lib/utils/enhance';
	import { toast } from '$lib/stores/toast';
	import { formatDate, formatDateTime } from '$lib/utils/dates';
	import { formatBps, formatMoney } from '$lib/utils/money';
	import {
		ADJUSTMENT_CALC_TYPES,
		ADJUSTMENT_TYPES,
		FILE_CATEGORIES,
		MILESTONE_STATUSES
	} from '$lib/types';
	import {
		adjustmentTypeLabel,
		collectionNote,
		deliveryStatusMeta,
		fileCategoryLabel,
		formatBytes,
		milestoneStatusMeta,
		paymentMethodLabel,
		paymentStatusMeta,
		paymentTypeLabel,
		projectStatusMeta,
		scheduleStatusMeta
	} from '$lib/utils/labels';

	let { data } = $props();

	const project = $derived(data.project);
	const status = $derived(projectStatusMeta(project.status));
	const delivery = $derived(deliveryStatusMeta(project.delivery.status));

	type Item = (typeof data.items)[number];
	type Adjustment = (typeof data.adjustments)[number];
	type Schedule = (typeof data.schedules)[number];
	type Milestone = (typeof data.milestones)[number];
	type Payment = (typeof data.payments)[number];

	// One modal per kind, holding the row being edited — `null` means "add new".
	let editProject = $state(false);
	let itemModal = $state<{ open: boolean; row: Item | null }>({ open: false, row: null });
	let adjustmentModal = $state<{ open: boolean; row: Adjustment | null }>({
		open: false,
		row: null
	});
	let scheduleModal = $state<{ open: boolean; row: Schedule | null }>({ open: false, row: null });
	let milestoneModal = $state<{ open: boolean; row: Milestone | null }>({ open: false, row: null });
	let paymentModal = $state<{ open: boolean; row: Payment | null }>({ open: false, row: null });
	let uploadModal = $state(false);

	let copied = $state(false);

	async function copyLink(url: string) {
		try {
			await navigator.clipboard.writeText(url);
			copied = true;
			toast('Public link copied.', 'success');
			setTimeout(() => (copied = false), 2500);
		} catch {
			toast('Could not copy the link. Select it and copy manually.', 'error');
		}
	}

	function centsToInput(cents: number): string {
		return (cents / 100).toFixed(2);
	}

	const statusActions = [
		{ value: 'ACTIVE', label: 'Mark active' },
		{ value: 'ON_HOLD', label: 'Put on hold' },
		{ value: 'COMPLETED', label: 'Mark completed' },
		{ value: 'CANCELLED', label: 'Cancel project' }
	];
</script>

<svelte:head><title>{titleFor(project.name)}</title></svelte:head>

<nav class="text-xs text-gray-500" aria-label="Breadcrumb">
	<a href="/projects" class="hover:text-gray-900">Projects</a>
	<span aria-hidden="true" class="px-1">/</span>
	<span class="text-gray-700">{project.name}</span>
</nav>

<header class="mt-3 flex flex-wrap items-start justify-between gap-4">
	<div class="min-w-0">
		<h1 class="text-[1.75rem] leading-tight font-semibold text-gray-900">{project.name}</h1>
		<p class="mt-1.5 text-sm text-gray-600">
			<a href="/clients/{data.client.id}" class="font-medium hover:text-gray-900">
				{data.client.name}
			</a>
			{#if data.client.company}
				<span class="text-gray-400"> · {data.client.company}</span>
			{/if}
		</p>
		<div class="mt-3 flex flex-wrap items-center gap-2">
			<Badge label={status.label} variant={status.variant} />
			<Badge label={delivery.label} variant={delivery.variant} />
			{#if project.delivery.status === 'OVERDUE'}
				<span class="text-xs text-red-700">
					<span class="num">{project.delivery.daysOverdue}</span>
					{project.delivery.daysOverdue === 1 ? 'day' : 'days'} overdue
				</span>
			{:else if project.delivery.status === 'ON_TRACK'}
				<span class="text-xs text-gray-500">
					<span class="num">{project.delivery.daysRemaining}</span>
					{project.delivery.daysRemaining === 1 ? 'day' : 'days'} remaining
				</span>
			{/if}
		</div>
	</div>

	<div class="flex flex-wrap items-center gap-2">
		<a
			href="/projects/{project.id}/edit"
			onclick={(e) => {
				e.preventDefault();
				editProject = true;
			}}
			class="btn-quiet btn-lg"
		>
			Edit project
		</a>
		<button
			type="button"
			class="btn-primary btn-lg"
			onclick={() => (paymentModal = { open: true, row: null })}
		>
			Record payment
		</button>
	</div>
</header>

<div class="mt-7 grid gap-5 lg:grid-cols-3">
	<!-- ------------------------------ Left column ------------------------------ -->
	<div class="space-y-5 lg:col-span-2">
		<SectionCard title="Pricing" description="Line items make up the project subtotal.">
			{#snippet actions()}
				<button
					type="button"
					class="btn-quiet"
					onclick={() => (itemModal = { open: true, row: null })}
				>
					Add item
				</button>
			{/snippet}

			{#if data.items.length === 0}
				<EmptyState
					title="No pricing items yet."
					description="Add what the client agreed to pay for."
				>
					<button
						type="button"
						class="btn-primary"
						onclick={() => (itemModal = { open: true, row: null })}
					>
						Add pricing item
					</button>
				</EmptyState>
			{:else}
				<div class="overflow-x-auto">
					<table class="min-w-full text-sm">
						<thead>
							<tr class="border-b border-gray-200">
								<th scope="col" class="eyebrow px-4 py-2 text-left">Item</th>
								<th scope="col" class="eyebrow px-4 py-2 text-right">Qty</th>
								<th scope="col" class="eyebrow px-4 py-2 text-right">Unit price</th>
								<th scope="col" class="eyebrow px-4 py-2 text-right">Amount</th>
								<th scope="col" class="px-4 py-2"><span class="sr-only">Actions</span></th>
							</tr>
						</thead>
						<tbody class="divide-y divide-gray-100">
							{#each data.items as item}
								<tr class="group">
									<!-- The item names the row, so it is the row's header cell. -->
									<th scope="row" class="px-4 py-2.5 text-left font-normal">
										<p class="font-medium text-gray-900">{item.name}</p>
										{#if item.description}
											<p class="mt-0.5 text-xs text-gray-500">{item.description}</p>
										{/if}
									</th>
									<td class="num px-4 py-2.5 text-right text-gray-600">{item.quantity}</td>
									<td class="num px-4 py-2.5 text-right text-gray-600">
										{formatMoney(item.unitPriceCents)}
									</td>
									<td class="num px-4 py-2.5 text-right font-medium text-gray-900">
										{formatMoney(item.quantity * item.unitPriceCents)}
									</td>
									<td class="px-4 py-2.5 text-right">
										<button
											type="button"
											class="text-xs font-medium text-gray-500 transition-opacity group-hover:opacity-100 hover:text-blue-700 focus-visible:opacity-100 pointer-fine:opacity-0"
											onclick={() => (itemModal = { open: true, row: item })}
										>
											Edit
										</button>
									</td>
								</tr>
							{/each}
						</tbody>
						<tfoot>
							<tr class="border-t border-gray-300">
								<td colspan="3" class="px-4 py-2.5 text-right text-sm font-medium text-gray-700">
									Subtotal
								</td>
								<td class="num px-4 py-2.5 text-right text-sm font-semibold text-gray-900">
									{formatMoney(project.financials.subtotalCents)}
								</td>
								<td></td>
							</tr>
						</tfoot>
					</table>
				</div>
			{/if}
		</SectionCard>

		<SectionCard title="Adjustments" description="Rush fees, discounts, taxes, and surcharges.">
			{#snippet actions()}
				<button
					type="button"
					class="btn-quiet"
					onclick={() => (adjustmentModal = { open: true, row: null })}
				>
					Add adjustment
				</button>
			{/snippet}

			{#if data.adjustments.length === 0}
				<EmptyState title="No adjustments." description="The total is the same as the subtotal." />
			{:else}
				<!--
					Driven by the computed lines rather than the raw rows, so the sign and
					the percentage base come from the same place the financial summary
					reads and the two can never disagree.
				-->
				<ul class="divide-y divide-gray-100">
					{#each project.financials.adjustments as line}
						{@const row = data.adjustments.find((a) => a.id === line.id)}
						<li class="group flex items-start justify-between gap-3 px-4 py-3">
							<div class="min-w-0">
								<p class="text-sm font-medium text-gray-900">{line.label}</p>
								<p class="mt-0.5 text-xs text-gray-500">
									{adjustmentTypeLabel(line.type)}
									{#if line.calcType === 'PERCENTAGE' && line.valueBps !== null}
										· <span class="num">{formatBps(line.valueBps)}</span> of
										<span class="num">{formatMoney(line.baseCents)}</span>
									{/if}
								</p>
							</div>
							<div class="flex shrink-0 items-center gap-3">
								<p
									class={`num text-sm font-medium ${
										line.isDiscount ? 'text-green-700' : 'text-gray-900'
									}`}
								>
									{line.isDiscount ? '−' : '+'}{formatMoney(line.magnitudeCents)}
								</p>
								{#if row}
									<button
										type="button"
										class="text-xs font-medium text-gray-500 transition-opacity group-hover:opacity-100 hover:text-blue-700 focus-visible:opacity-100 pointer-fine:opacity-0"
										onclick={() => (adjustmentModal = { open: true, row })}
									>
										Edit
									</button>
								{/if}
							</div>
						</li>
					{/each}
				</ul>
			{/if}
		</SectionCard>

		<SectionCard
			title="Payment schedule"
			description="Status comes from matching actual payments against the plan."
		>
			{#snippet actions()}
				<button
					type="button"
					class="btn-quiet"
					onclick={() => (scheduleModal = { open: true, row: null })}
				>
					Add entry
				</button>
			{/snippet}

			{#if data.schedules.length === 0}
				<EmptyState title="No payment schedule." description="Add the instalments you agreed on.">
					<button
						type="button"
						class="btn-primary"
						onclick={() => (scheduleModal = { open: true, row: null })}
					>
						Add schedule entry
					</button>
				</EmptyState>
			{:else}
				<ul class="divide-y divide-gray-100">
					{#each data.schedules as schedule}
						{@const meta = scheduleStatusMeta(schedule.status)}
						<li class="group px-4 py-3">
							<div class="flex flex-wrap items-start justify-between gap-3">
								<div class="min-w-0">
									<p class="text-sm font-medium text-gray-900">{schedule.name}</p>
									<p class="mt-0.5 text-xs text-gray-500">
										Due <span class="num">{formatDate(schedule.dueDate)}</span>
										{#if schedule.description}
											· {schedule.description}
										{/if}
									</p>
								</div>
								<div class="flex items-center gap-3 text-right">
									<div>
										<p class="num text-sm font-medium text-gray-900">
											{formatMoney(schedule.expectedAmountCents)}
										</p>
										<div class="mt-1 flex items-center justify-end gap-2">
											<Badge label={meta.label} variant={meta.variant} size="sm" />
										</div>
									</div>
									<button
										type="button"
										class="text-xs font-medium text-gray-500 transition-opacity group-hover:opacity-100 hover:text-blue-700 focus-visible:opacity-100 pointer-fine:opacity-0"
										onclick={() => (scheduleModal = { open: true, row: schedule })}
									>
										Edit
									</button>
								</div>
							</div>
							{#if schedule.allocatedCents > 0 && schedule.status !== 'PAID'}
								<p class="mt-1 text-xs text-gray-500">
									<span class="num">{formatMoney(schedule.allocatedCents)}</span> matched so far
								</p>
							{/if}
						</li>
					{/each}
				</ul>
			{/if}
		</SectionCard>

		<SectionCard
			title="Payments"
			id="payments"
			description="Every peso recorded against this project."
		>
			{#snippet actions()}
				<button
					type="button"
					class="btn-quiet"
					onclick={() => (paymentModal = { open: true, row: null })}
				>
					Record payment
				</button>
			{/snippet}

			{#if data.payments.length === 0}
				<EmptyState
					title="No payments recorded yet."
					description="Log the first payment you received."
				>
					<button
						type="button"
						class="btn-primary"
						onclick={() => (paymentModal = { open: true, row: null })}
					>
						Record payment
					</button>
				</EmptyState>
			{:else}
				<ul class="divide-y divide-gray-100">
					{#each data.payments as payment}
						{@const record = paymentStatusMeta(payment.status)}
						<li class="group px-4 py-3" class:opacity-55={payment.status === 'VOIDED'}>
							<div class="flex flex-wrap items-start justify-between gap-3">
								<div class="min-w-0">
									<p class="flex items-baseline gap-2">
										<span
											class={`num text-base font-semibold ${
												payment.type === 'REFUND' ? 'text-amber-700' : 'text-gray-900'
											}`}
										>
											{payment.type === 'REFUND' ? '−' : ''}{formatMoney(payment.amountCents)}
										</span>
										<span class="text-xs text-gray-500">
											{paymentTypeLabel(payment.type)} · {paymentMethodLabel(payment.method)}
										</span>
									</p>
									<p class="mt-1 text-xs text-gray-500">
										<span class="num">{formatDate(payment.paymentDate)}</span>
										{#if payment.reference}
											· Ref <span class="num">{payment.reference}</span>
										{/if}
										{#if payment.payerName}
											· {payment.payerName}
										{/if}
									</p>
									{#if payment.description}
										<p class="mt-1 text-sm text-gray-600">{payment.description}</p>
									{/if}
									<div class="mt-2 flex flex-wrap items-center gap-2">
										{#if payment.status === 'VOIDED'}
											<Badge label={record.label} variant={record.variant} size="sm" />
										{/if}
										{#if payment.visiblePublicly}
											<Badge label="Shared with client" variant="blue" size="sm" />
										{/if}
										{#if payment.proof}
											<a
												href={`/files/${payment.proof.id}`}
												target="_blank"
												rel="noopener"
												class="text-xs font-medium text-blue-700 hover:text-blue-800"
											>
												View proof ({formatBytes(payment.proof.sizeBytes)})
											</a>
										{/if}
									</div>
								</div>

								<div class="flex shrink-0 items-center gap-2">
									<button
										type="button"
										class="btn-quiet"
										onclick={() => (paymentModal = { open: true, row: payment })}
									>
										Edit
									</button>
									{#if payment.status === 'ACTIVE'}
										<form
											method="POST"
											action="?/voidPayment"
											use:confirmSubmit={{
												title: 'Void this payment?',
												message: `${formatMoney(payment.amountCents)} will stop counting toward the total paid. The record is kept for your audit trail.`,
												confirmLabel: 'Void payment'
											}}
											use:enhanceFeedback={{ successMessage: 'Payment voided.' }}
										>
											<input type="hidden" name="paymentId" value={payment.id} />
											<button type="submit" class="btn-danger">Void</button>
										</form>
									{/if}
								</div>
							</div>
						</li>
					{/each}
				</ul>
			{/if}
		</SectionCard>

		<SectionCard title="Milestones" description="Project progress is calculated from these.">
			{#snippet actions()}
				<button
					type="button"
					class="btn-quiet"
					onclick={() => (milestoneModal = { open: true, row: null })}
				>
					Add milestone
				</button>
			{/snippet}

			{#if data.milestones.length === 0}
				<EmptyState
					title="No milestones added."
					description="Add milestones and progress starts tracking itself."
				>
					<button
						type="button"
						class="btn-primary"
						onclick={() => (milestoneModal = { open: true, row: null })}
					>
						Add milestone
					</button>
				</EmptyState>
			{:else}
				<ul class="divide-y divide-gray-100">
					{#each data.milestones as milestone, index}
						{@const meta = milestoneStatusMeta(milestone.status)}
						<li class="group flex flex-wrap items-start justify-between gap-3 px-4 py-3">
							<div class="min-w-0">
								<p class="text-sm font-medium text-gray-900">{milestone.name}</p>
								<p class="mt-0.5 text-xs text-gray-500">
									{#if milestone.completedAt}
										Completed
										<span class="num">{formatDateTime(milestone.completedAt, data.timeZone)}</span>
									{:else if milestone.dueDate}
										Due <span class="num">{formatDate(milestone.dueDate)}</span>
									{:else}
										No due date
									{/if}
								</p>
								{#if milestone.description}
									<p class="mt-1 text-sm text-gray-600">{milestone.description}</p>
								{/if}
							</div>
							<div class="flex flex-wrap items-center gap-2">
								<Badge label={meta.label} variant={meta.variant} size="sm" />
								<form
									method="POST"
									action="?/setMilestoneStatus"
									use:enhanceFeedback={{ successMessage: 'Milestone updated.' }}
								>
									<input type="hidden" name="milestoneId" value={milestone.id} />
									<input
										type="hidden"
										name="status"
										value={milestone.status === 'COMPLETED' ? 'IN_PROGRESS' : 'COMPLETED'}
									/>
									<button type="submit" class="btn-quiet">
										{milestone.status === 'COMPLETED' ? 'Reopen' : 'Complete'}
									</button>
								</form>
								<div
									class="flex transition-opacity group-hover:opacity-100 focus-within:opacity-100 pointer-fine:opacity-0"
								>
									<form method="POST" action="?/moveMilestone" use:enhanceFeedback={{}}>
										<input type="hidden" name="milestoneId" value={milestone.id} />
										<input type="hidden" name="direction" value="up" />
										<button
											type="submit"
											class="btn-quiet rounded-r-none"
											disabled={index === 0}
											aria-label={`Move ${milestone.name} earlier`}
										>
											↑
										</button>
									</form>
									<form method="POST" action="?/moveMilestone" use:enhanceFeedback={{}}>
										<input type="hidden" name="milestoneId" value={milestone.id} />
										<input type="hidden" name="direction" value="down" />
										<button
											type="submit"
											class="btn-quiet -ml-px rounded-l-none"
											disabled={index === data.milestones.length - 1}
											aria-label={`Move ${milestone.name} later`}
										>
											↓
										</button>
									</form>
								</div>
								<button
									type="button"
									class="text-xs font-medium text-gray-500 transition-opacity group-hover:opacity-100 hover:text-blue-700 focus-visible:opacity-100 pointer-fine:opacity-0"
									onclick={() => (milestoneModal = { open: true, row: milestone })}
								>
									Edit
								</button>
							</div>
						</li>
					{/each}
				</ul>
			{/if}
		</SectionCard>

		<SectionCard title="Files" description="Contracts, receipts, and proofs of payment.">
			{#snippet actions()}
				<button type="button" class="btn-quiet" onclick={() => (uploadModal = true)}>
					Upload file
				</button>
			{/snippet}

			{#if data.files.length === 0}
				<EmptyState
					title="No files uploaded."
					description="Keep contracts and receipts with the project."
				>
					<button type="button" class="btn-primary" onclick={() => (uploadModal = true)}>
						Upload a file
					</button>
				</EmptyState>
			{:else}
				<ul class="divide-y divide-gray-100">
					{#each data.files as file}
						<li class="group flex flex-wrap items-center justify-between gap-3 px-4 py-3">
							<div class="min-w-0">
								<a
									href={`/files/${file.id}`}
									target="_blank"
									rel="noopener"
									class="text-sm font-medium text-blue-700 hover:text-blue-800"
								>
									{file.originalName}
								</a>
								<p class="mt-0.5 text-xs text-gray-500">
									{fileCategoryLabel(file.category)} ·
									<span class="num">{formatBytes(file.sizeBytes)}</span> ·
									<span class="num">{formatDateTime(file.createdAt, data.timeZone)}</span>
								</p>
							</div>
							<div class="flex items-center gap-2">
								<Badge
									label={file.visibility === 'PUBLIC' ? 'Shared' : 'Private'}
									variant={file.visibility === 'PUBLIC' ? 'blue' : 'gray'}
									size="sm"
								/>
								<form
									method="POST"
									action="?/deleteFile"
									use:confirmSubmit={{
										title: 'Delete file?',
										message: `“${file.originalName}” will be removed from storage for good.`,
										confirmLabel: 'Delete file'
									}}
									use:enhanceFeedback={{ successMessage: 'File deleted.' }}
									class="transition-opacity group-hover:opacity-100 focus-within:opacity-100 pointer-fine:opacity-0"
								>
									<input type="hidden" name="fileId" value={file.id} />
									<button type="submit" class="btn-danger">Delete</button>
								</form>
							</div>
						</li>
					{/each}
				</ul>
			{/if}
		</SectionCard>

		<SectionCard title="Timeline" description="Everything that happened on this project.">
			{#if data.activity.length === 0}
				<EmptyState title="Nothing has happened yet." />
			{:else}
				<div class="p-4 md:p-5">
					<Timeline events={data.activity} timeZone={data.timeZone} showVisibility />
				</div>
			{/if}
		</SectionCard>
	</div>

	<!-- ------------------------------ Right column ------------------------------ -->
	<div class="space-y-5">
		<SectionCard title="Financial summary">
			<FinancialSummary financials={project.financials} />
			{#if collectionNote(project.collection)}
				<p
					class={`border-t border-gray-200 px-4 py-3 text-sm md:px-5 ${
						project.collection.urgency === 'OVERDUE' ? 'text-red-700' : 'text-amber-700'
					}`}
				>
					{collectionNote(project.collection)}
					{#if project.collection.overdueAmountCents > 0}
						· <span class="num">{formatMoney(project.collection.overdueAmountCents)}</span> past due
					{/if}
				</p>
			{/if}
		</SectionCard>

		<SectionCard title="Progress & delivery">
			<div class="space-y-4 p-4 md:p-5">
				<ProgressBar
					percent={project.progress.percent}
					label="Milestones"
					hint={project.progress.total > 0
						? `${project.progress.completed} of ${project.progress.total} completed`
						: 'Add milestones to track progress'}
				/>
				<dl class="space-y-2 text-sm">
					<div class="flex items-baseline justify-between gap-4">
						<dt class="text-gray-600">Start date</dt>
						<dd class="num text-gray-900">{formatDate(project.startDate)}</dd>
					</div>
					<div class="flex items-baseline justify-between gap-4">
						<dt class="text-gray-600">Agreed delivery</dt>
						<dd class="num text-gray-900">{formatDate(project.agreedDeliveryDate)}</dd>
					</div>
					<div class="flex items-baseline justify-between gap-4">
						<dt class="text-gray-600">Completed</dt>
						<dd class="num text-gray-900">{formatDate(project.actualCompletionDate)}</dd>
					</div>
					{#if project.delivery.durationDays !== null}
						<div class="flex items-baseline justify-between gap-4">
							<dt class="text-gray-600">Planned duration</dt>
							<dd class="text-gray-900">
								<span class="num">{project.delivery.durationDays}</span> days
							</dd>
						</div>
					{/if}
					{#if project.delivery.elapsedDays !== null}
						<div class="flex items-baseline justify-between gap-4">
							<dt class="text-gray-600">Elapsed</dt>
							<dd class="text-gray-900">
								<span class="num">{project.delivery.elapsedDays}</span> days
							</dd>
						</div>
					{/if}
				</dl>
			</div>
		</SectionCard>

		<SectionCard title="Status">
			<div class="flex flex-wrap gap-2 p-4">
				{#each statusActions as action}
					{#if project.status !== action.value}
						<form
							method="POST"
							action="?/setStatus"
							use:enhanceFeedback={{ successMessage: 'Project status updated.' }}
						>
							<input type="hidden" name="status" value={action.value} />
							<button
								type="submit"
								class={action.value === 'CANCELLED' ? 'btn-danger' : 'btn-quiet'}
							>
								{action.label}
							</button>
						</form>
					{/if}
				{/each}
			</div>
		</SectionCard>

		<SectionCard title="Client link" description="A read-only page you can send to the client.">
			<div class="space-y-3 p-4">
				{#if data.publicUrl}
					<Badge label="Sharing is on" variant="green" size="sm" />
					<div class="flex items-center gap-2">
						<input
							readonly
							value={data.publicUrl}
							aria-label="Public project link"
							class="field num bg-gray-50 text-xs"
						/>
						<button type="button" class="btn-quiet" onclick={() => copyLink(data.publicUrl!)}>
							{copied ? 'Copied' : 'Copy'}
						</button>
					</div>
					<div class="flex flex-wrap gap-2">
						<a href={data.publicUrl} target="_blank" rel="noopener" class="btn-quiet">
							Open preview
						</a>
						<form
							method="POST"
							action="?/share"
							use:confirmSubmit={{
								title: 'Regenerate the link?',
								message:
									'The current link stops working straight away, and anyone using it will need the new one.',
								confirmLabel: 'Regenerate link'
							}}
							use:enhanceFeedback={{ successMessage: 'Public link regenerated.' }}
						>
							<input type="hidden" name="mode" value="regenerate" />
							<button type="submit" class="btn-quiet">Regenerate</button>
						</form>
						<form
							method="POST"
							action="?/share"
							use:confirmSubmit={{
								title: 'Turn off sharing?',
								message: 'The client loses access to the project page straight away.',
								confirmLabel: 'Turn off sharing'
							}}
							use:enhanceFeedback={{ successMessage: 'Public sharing turned off.' }}
						>
							<input type="hidden" name="mode" value="disable" />
							<button type="submit" class="btn-danger">Turn off</button>
						</form>
					</div>
				{:else}
					<p class="text-sm text-gray-600">
						Sharing is off. Nobody outside your account can see this project.
					</p>
					{#if project.status === 'DRAFT' || project.status === 'CANCELLED'}
						<p class="text-xs text-amber-700">
							Draft and cancelled projects are never shared. Mark the project active first.
						</p>
					{/if}
					<form
						method="POST"
						action="?/share"
						use:enhanceFeedback={{ successMessage: 'Public sharing turned on.' }}
					>
						<input type="hidden" name="mode" value="enable" />
						<button type="submit" class="btn-primary">Turn on sharing</button>
					</form>
				{/if}
			</div>
		</SectionCard>

		<SectionCard title="Internal notes" description="Only you can see these.">
			<div class="p-4 text-sm text-gray-700">
				{#if project.notes}
					<p class="whitespace-pre-wrap">{project.notes}</p>
				{:else}
					<p class="text-gray-500">Nothing noted yet.</p>
				{/if}
				<button
					type="button"
					class="mt-3 text-xs font-medium text-blue-700 hover:text-blue-800"
					onclick={() => (editProject = true)}
				>
					Edit notes
				</button>
			</div>
		</SectionCard>

		<SectionCard title="Delete project">
			<div class="p-4">
				<p class="text-xs text-gray-600">
					Deleting removes the pricing, milestones, and files. Projects with recorded payments can't
					be deleted — cancel them instead so the financial history survives.
				</p>
				<form
					method="POST"
					action="?/deleteProject"
					use:confirmSubmit={{
						title: 'Delete this project?',
						message: `“${project.name}” and everything attached to it will be removed for good.`,
						confirmLabel: 'Delete project'
					}}
					use:enhanceFeedback={{ errorMessage: 'This project could not be deleted.' }}
					class="mt-3"
				>
					<button type="submit" class="btn-danger">Delete project</button>
				</form>
			</div>
		</SectionCard>
	</div>
</div>

<!-- ---------------------------------- Modals ---------------------------------- -->

<Modal bind:open={editProject} title="Edit project" description={project.name} size="lg">
	<ProjectForm
		clients={[{ id: data.client.id, name: data.client.name, company: data.client.company }]}
		initial={{
			clientId: project.clientId,
			name: project.name,
			description: project.description ?? '',
			notes: project.notes ?? '',
			startDate: project.startDate ?? '',
			agreedDeliveryDate: project.agreedDeliveryDate ?? '',
			actualCompletionDate: project.actualCompletionDate ?? '',
			status: project.status
		}}
		action={`/projects/${project.id}/edit?/update`}
		submitLabel="Save changes"
		withLines={false}
		successMessage="Project updated."
		onCancel={() => (editProject = false)}
		onDone={() => (editProject = false)}
	/>
</Modal>

<Modal
	bind:open={itemModal.open}
	title={itemModal.row ? 'Edit pricing item' : 'Add pricing item'}
	description="The amount is always quantity × unit price."
>
	{#key itemModal.row?.id}
		<form
			method="POST"
			action={itemModal.row ? '?/updateItem' : '?/addItem'}
			use:enhanceFeedback={{
				successMessage: itemModal.row ? 'Item updated.' : 'Item added.',
				onSuccess: () => (itemModal = { open: false, row: null })
			}}
			class="space-y-4"
		>
			{#if itemModal.row}
				<input type="hidden" name="itemId" value={itemModal.row.id} />
			{/if}
			<div>
				<label for="item-name" class="mb-1 block text-sm font-medium text-gray-700">
					Item name <span class="text-red-600">*</span>
				</label>
				<input
					id="item-name"
					name="name"
					required
					placeholder="e.g. App development"
					value={itemModal.row?.name ?? ''}
					class="field"
				/>
			</div>
			<div>
				<label for="item-description" class="mb-1 block text-sm font-medium text-gray-700">
					Description
				</label>
				<input
					id="item-description"
					name="description"
					value={itemModal.row?.description ?? ''}
					class="field"
				/>
			</div>
			<div class="grid gap-4 sm:grid-cols-2">
				<div>
					<label for="item-quantity" class="mb-1 block text-sm font-medium text-gray-700">
						Quantity
					</label>
					<input
						id="item-quantity"
						name="quantity"
						type="number"
						min="1"
						step="1"
						value={itemModal.row?.quantity ?? 1}
						class="field num"
					/>
				</div>
				<div>
					<label for="item-price" class="mb-1 block text-sm font-medium text-gray-700">
						Unit price
					</label>
					<input
						id="item-price"
						name="unitPrice"
						inputmode="decimal"
						placeholder="0.00"
						value={itemModal.row ? centsToInput(itemModal.row.unitPriceCents) : ''}
						class="field num"
					/>
				</div>
			</div>

			<div class="flex justify-between gap-2 pt-2">
				{#if itemModal.row}
					<button
						type="submit"
						formaction="?/deleteItem"
						class="btn-danger"
						onclick={(e) => {
							if (!confirm('Remove this item? The project total will be recalculated.'))
								e.preventDefault();
						}}
					>
						Remove item
					</button>
				{:else}
					<span></span>
				{/if}
				<div class="flex gap-2">
					<button
						type="button"
						class="btn-quiet"
						onclick={() => (itemModal = { open: false, row: null })}
					>
						Cancel
					</button>
					<button type="submit" class="btn-primary">
						{itemModal.row ? 'Save item' : 'Add item'}
					</button>
				</div>
			</div>
		</form>
	{/key}
</Modal>

<Modal
	bind:open={adjustmentModal.open}
	title={adjustmentModal.row ? 'Edit adjustment' : 'Add adjustment'}
	description="Percentages are applied to the subtotal."
>
	{#key adjustmentModal.row?.id}
		<form
			method="POST"
			action={adjustmentModal.row ? '?/updateAdjustment' : '?/addAdjustment'}
			use:enhanceFeedback={{
				successMessage: adjustmentModal.row ? 'Adjustment updated.' : 'Adjustment added.',
				onSuccess: () => (adjustmentModal = { open: false, row: null })
			}}
			class="space-y-4"
		>
			{#if adjustmentModal.row}
				<input type="hidden" name="adjustmentId" value={adjustmentModal.row.id} />
			{/if}
			<div>
				<label for="adj-label" class="mb-1 block text-sm font-medium text-gray-700">
					Label <span class="text-red-600">*</span>
				</label>
				<input
					id="adj-label"
					name="label"
					required
					placeholder="e.g. Rush fee"
					value={adjustmentModal.row?.label ?? ''}
					class="field"
				/>
			</div>
			<div class="grid gap-4 sm:grid-cols-3">
				<div>
					<label for="adj-type" class="mb-1 block text-sm font-medium text-gray-700">Type</label>
					<select
						id="adj-type"
						name="type"
						value={adjustmentModal.row?.type ?? 'DISCOUNT'}
						class="field"
					>
						{#each ADJUSTMENT_TYPES as type}
							<option value={type}>{adjustmentTypeLabel(type)}</option>
						{/each}
					</select>
				</div>
				<div>
					<label for="adj-calc" class="mb-1 block text-sm font-medium text-gray-700">
						Calculated as
					</label>
					<select
						id="adj-calc"
						name="calcType"
						value={adjustmentModal.row?.calcType ?? 'PERCENTAGE'}
						class="field"
					>
						{#each ADJUSTMENT_CALC_TYPES as calcType}
							<option value={calcType}
								>{calcType === 'PERCENTAGE' ? 'Percentage' : 'Fixed ₱'}</option
							>
						{/each}
					</select>
				</div>
				<div>
					<label for="adj-value" class="mb-1 block text-sm font-medium text-gray-700">Value</label>
					<input
						id="adj-value"
						name="value"
						inputmode="decimal"
						placeholder="2"
						value={adjustmentModal.row
							? adjustmentModal.row.calcType === 'PERCENTAGE'
								? String((adjustmentModal.row.valueBps ?? 0) / 100)
								: centsToInput(adjustmentModal.row.amountCents ?? 0)
							: ''}
						class="field num"
					/>
				</div>
			</div>

			<div class="flex justify-between gap-2 pt-2">
				{#if adjustmentModal.row}
					<button
						type="submit"
						formaction="?/deleteAdjustment"
						class="btn-danger"
						onclick={(e) => {
							if (!confirm('Remove this adjustment? The project total will be recalculated.'))
								e.preventDefault();
						}}
					>
						Remove
					</button>
				{:else}
					<span></span>
				{/if}
				<div class="flex gap-2">
					<button
						type="button"
						class="btn-quiet"
						onclick={() => (adjustmentModal = { open: false, row: null })}
					>
						Cancel
					</button>
					<button type="submit" class="btn-primary">
						{adjustmentModal.row ? 'Save adjustment' : 'Add adjustment'}
					</button>
				</div>
			</div>
		</form>
	{/key}
</Modal>

<Modal
	bind:open={scheduleModal.open}
	title={scheduleModal.row ? 'Edit schedule entry' : 'Add schedule entry'}
	description="Payments are matched against these automatically."
>
	{#key scheduleModal.row?.id}
		<form
			method="POST"
			action={scheduleModal.row ? '?/updateSchedule' : '?/addSchedule'}
			use:enhanceFeedback={{
				successMessage: scheduleModal.row ? 'Schedule updated.' : 'Schedule entry added.',
				onSuccess: () => (scheduleModal = { open: false, row: null })
			}}
			class="space-y-4"
		>
			{#if scheduleModal.row}
				<input type="hidden" name="scheduleId" value={scheduleModal.row.id} />
			{/if}
			<div>
				<label for="sch-name" class="mb-1 block text-sm font-medium text-gray-700">
					Name <span class="text-red-600">*</span>
				</label>
				<input
					id="sch-name"
					name="name"
					required
					placeholder="e.g. Down payment"
					value={scheduleModal.row?.name ?? ''}
					class="field"
				/>
			</div>
			<div>
				<label for="sch-description" class="mb-1 block text-sm font-medium text-gray-700">
					Description
				</label>
				<input
					id="sch-description"
					name="description"
					value={scheduleModal.row?.description ?? ''}
					class="field"
				/>
			</div>
			<div class="grid gap-4 sm:grid-cols-2">
				<div>
					<label for="sch-amount" class="mb-1 block text-sm font-medium text-gray-700">
						Expected amount
					</label>
					<input
						id="sch-amount"
						name="expectedAmount"
						inputmode="decimal"
						placeholder="0.00"
						value={scheduleModal.row ? centsToInput(scheduleModal.row.expectedAmountCents) : ''}
						class="field num"
					/>
				</div>
				<div>
					<label for="sch-due" class="mb-1 block text-sm font-medium text-gray-700">Due date</label>
					<input
						id="sch-due"
						name="dueDate"
						type="date"
						value={scheduleModal.row?.dueDate ?? ''}
						class="field num"
					/>
				</div>
			</div>

			<div class="flex items-center justify-between gap-2 pt-2">
				{#if scheduleModal.row}
					<span class="text-xs text-gray-500">
						{scheduleModal.row.cancelledAt
							? 'This entry is cancelled.'
							: 'Cancelling keeps the entry on record.'}
					</span>
				{:else}
					<span></span>
				{/if}
				<div class="flex gap-2">
					<button
						type="button"
						class="btn-quiet"
						onclick={() => (scheduleModal = { open: false, row: null })}
					>
						Cancel
					</button>
					<button type="submit" class="btn-primary">
						{scheduleModal.row ? 'Save entry' : 'Add entry'}
					</button>
				</div>
			</div>
		</form>

		{#if scheduleModal.row}
			<form
				method="POST"
				action={scheduleModal.row.cancelledAt ? '?/restoreSchedule' : '?/cancelSchedule'}
				use:enhanceFeedback={{
					successMessage: 'Schedule entry updated.',
					onSuccess: () => (scheduleModal = { open: false, row: null })
				}}
				class="mt-4 border-t border-gray-200 pt-4"
			>
				<input type="hidden" name="scheduleId" value={scheduleModal.row.id} />
				<button type="submit" class={scheduleModal.row.cancelledAt ? 'btn-quiet' : 'btn-danger'}>
					{scheduleModal.row.cancelledAt ? 'Restore entry' : 'Cancel this entry'}
				</button>
			</form>
		{/if}
	{/key}
</Modal>

<Modal
	bind:open={milestoneModal.open}
	title={milestoneModal.row ? 'Edit milestone' : 'Add milestone'}
	description="Completed milestones drive the progress figure."
>
	{#key milestoneModal.row?.id}
		<form
			method="POST"
			action={milestoneModal.row ? '?/updateMilestone' : '?/addMilestone'}
			use:enhanceFeedback={{
				successMessage: milestoneModal.row ? 'Milestone updated.' : 'Milestone added.',
				onSuccess: () => (milestoneModal = { open: false, row: null })
			}}
			class="space-y-4"
		>
			{#if milestoneModal.row}
				<input type="hidden" name="milestoneId" value={milestoneModal.row.id} />
			{/if}
			<div>
				<label for="ms-name" class="mb-1 block text-sm font-medium text-gray-700">
					Name <span class="text-red-600">*</span>
				</label>
				<input
					id="ms-name"
					name="name"
					required
					placeholder="e.g. Development"
					value={milestoneModal.row?.name ?? ''}
					class="field"
				/>
			</div>
			<div>
				<label for="ms-description" class="mb-1 block text-sm font-medium text-gray-700">
					Description
				</label>
				<input
					id="ms-description"
					name="description"
					value={milestoneModal.row?.description ?? ''}
					class="field"
				/>
			</div>
			<div class="grid gap-4 sm:grid-cols-3">
				<div>
					<label for="ms-start" class="mb-1 block text-sm font-medium text-gray-700">Start</label>
					<input
						id="ms-start"
						name="startDate"
						type="date"
						value={milestoneModal.row?.startDate ?? ''}
						class="field num"
					/>
				</div>
				<div>
					<label for="ms-due" class="mb-1 block text-sm font-medium text-gray-700">Due</label>
					<input
						id="ms-due"
						name="dueDate"
						type="date"
						value={milestoneModal.row?.dueDate ?? ''}
						class="field num"
					/>
				</div>
				<div>
					<label for="ms-status" class="mb-1 block text-sm font-medium text-gray-700">Status</label>
					<select
						id="ms-status"
						name="status"
						value={milestoneModal.row?.status ?? 'PENDING'}
						class="field"
					>
						{#each MILESTONE_STATUSES as milestoneStatus}
							<option value={milestoneStatus}>{milestoneStatusMeta(milestoneStatus).label}</option>
						{/each}
					</select>
				</div>
			</div>

			<div class="flex justify-between gap-2 pt-2">
				{#if milestoneModal.row}
					<button
						type="submit"
						formaction="?/deleteMilestone"
						class="btn-danger"
						onclick={(e) => {
							if (!confirm('Delete this milestone? Progress will be recalculated.'))
								e.preventDefault();
						}}
					>
						Delete
					</button>
				{:else}
					<span></span>
				{/if}
				<div class="flex gap-2">
					<button
						type="button"
						class="btn-quiet"
						onclick={() => (milestoneModal = { open: false, row: null })}
					>
						Cancel
					</button>
					<button type="submit" class="btn-primary">
						{milestoneModal.row ? 'Save milestone' : 'Add milestone'}
					</button>
				</div>
			</div>
		</form>
	{/key}
</Modal>

<Modal
	bind:open={paymentModal.open}
	title={paymentModal.row ? 'Edit payment' : 'Record payment'}
	description={paymentModal.row
		? 'Changes are recorded in the project timeline.'
		: 'Money you have actually received against this project.'}
	size="lg"
>
	{#key paymentModal.row?.id}
		<PaymentForm
			action={paymentModal.row ? '?/updatePayment' : '?/recordPayment'}
			today={data.today}
			submitLabel={paymentModal.row ? 'Save payment' : 'Record payment'}
			successMessage={paymentModal.row ? 'Payment updated.' : 'Payment recorded.'}
			onCancel={() => (paymentModal = { open: false, row: null })}
			onDone={() => (paymentModal = { open: false, row: null })}
			initial={paymentModal.row
				? {
						id: paymentModal.row.id,
						paymentDate: paymentModal.row.paymentDate,
						amount: centsToInput(paymentModal.row.amountCents),
						method: paymentModal.row.method,
						type: paymentModal.row.type,
						reference: paymentModal.row.reference,
						description: paymentModal.row.description,
						payerName: paymentModal.row.payerName,
						notes: paymentModal.row.notes,
						visiblePublicly: paymentModal.row.visiblePublicly,
						showPayer: paymentModal.row.showPayer,
						showReference: paymentModal.row.showReference,
						showProof: paymentModal.row.showProof
					}
				: null}
		/>
	{/key}
</Modal>

<Modal
	bind:open={uploadModal}
	title="Upload file"
	description="JPEG, PNG, WebP, GIF, or PDF up to 10 MB."
>
	<form
		method="POST"
		action="?/uploadFile"
		enctype="multipart/form-data"
		use:enhanceFeedback={{
			successMessage: 'File uploaded.',
			onSuccess: () => (uploadModal = false)
		}}
		class="space-y-4"
	>
		<div>
			<label for="file-input" class="mb-1 block text-sm font-medium text-gray-700">File</label>
			<input
				id="file-input"
				name="file"
				type="file"
				required
				accept="image/jpeg,image/png,image/webp,image/gif,application/pdf"
				class="block w-full text-sm text-gray-600 file:mr-3 file:rounded-md file:border-0 file:bg-gray-100 file:px-3 file:py-2 file:text-sm file:font-medium file:text-gray-700 hover:file:bg-gray-200"
			/>
		</div>
		<div class="grid gap-4 sm:grid-cols-2">
			<div>
				<label for="file-category" class="mb-1 block text-sm font-medium text-gray-700">
					Category
				</label>
				<select id="file-category" name="category" class="field">
					{#each FILE_CATEGORIES as category}
						<option value={category}>{fileCategoryLabel(category)}</option>
					{/each}
				</select>
			</div>
			<div>
				<label for="file-visibility" class="mb-1 block text-sm font-medium text-gray-700">
					Who can see it
				</label>
				<select id="file-visibility" name="visibility" class="field">
					<option value="PRIVATE">Only me</option>
					<option value="PUBLIC">The client too</option>
				</select>
			</div>
		</div>
		<div class="flex justify-end gap-2 pt-2">
			<button type="button" class="btn-quiet" onclick={() => (uploadModal = false)}>Cancel</button>
			<button type="submit" class="btn-primary">Upload file</button>
		</div>
	</form>
</Modal>
