<script lang="ts">
	import Badge from '$lib/components/Badge.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import Modal from '$lib/components/Modal.svelte';
	import PaymentForm from '$lib/components/PaymentForm.svelte';
	import SectionCard from '$lib/components/SectionCard.svelte';
	import { confirmSubmit } from '$lib/utils/confirm-action';
	import { enhanceFeedback } from '$lib/utils/enhance';
	import { formatDate, formatDateTime } from '$lib/utils/dates';
	import { formatMoney } from '$lib/utils/money';
	import { MILESTONE_STATUSES } from '$lib/types';
	import {
		formatBytes,
		milestoneStatusMeta,
		paymentMethodLabel,
		paymentStatusMeta,
		paymentTypeLabel,
		scheduleStatusMeta
	} from '$lib/utils/labels';

	let { data } = $props();

	const project = $derived(data.project);

	type Schedule = (typeof data.schedules)[number];
	type Milestone = (typeof data.milestones)[number];
	type Payment = (typeof data.payments)[number];

	let scheduleModal = $state<{ open: boolean; row: Schedule | null }>({ open: false, row: null });
	let milestoneModal = $state<{ open: boolean; row: Milestone | null }>({ open: false, row: null });
	let paymentModal = $state<{ open: boolean; row: Payment | null }>({ open: false, row: null });

	function centsToInput(cents: number): string {
		return (cents / 100).toFixed(2);
	}
</script>

<div class="grid gap-5 lg:grid-cols-3">
	<div class="space-y-5 lg:col-span-2">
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
											action="/projects/{project.id}?/voidPayment"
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
	</div>

	<div class="space-y-5">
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
									action="/projects/{project.id}?/setMilestoneStatus"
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
									<form
										method="POST"
										action="/projects/{project.id}?/moveMilestone"
										use:enhanceFeedback={{}}
									>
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
									<form
										method="POST"
										action="/projects/{project.id}?/moveMilestone"
										use:enhanceFeedback={{}}
									>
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
	</div>
</div>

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
			action={paymentModal.row
				? `/projects/${project.id}?/updatePayment`
				: `/projects/${project.id}?/recordPayment`}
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
	bind:open={scheduleModal.open}
	title={scheduleModal.row ? 'Edit schedule entry' : 'Add schedule entry'}
	description="Payments are matched against these automatically."
>
	{#key scheduleModal.row?.id}
		<form
			method="POST"
			action={scheduleModal.row
				? `/projects/${project.id}?/updateSchedule`
				: `/projects/${project.id}?/addSchedule`}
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
				action={scheduleModal.row.cancelledAt
					? `/projects/${project.id}?/restoreSchedule`
					: `/projects/${project.id}?/cancelSchedule`}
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
			action={milestoneModal.row
				? `/projects/${project.id}?/updateMilestone`
				: `/projects/${project.id}?/addMilestone`}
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
						formaction="/projects/{project.id}?/deleteMilestone"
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
