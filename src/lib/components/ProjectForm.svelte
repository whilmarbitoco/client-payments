<script lang="ts">
	import { enhanceFeedback } from '$lib/utils/enhance';
	import { calculateProjectFinancials } from '$lib/finance';
	import { formatMoney, parseMoneyToCents, parsePercentToBps } from '$lib/utils/money';
	import {
		ADJUSTMENT_CALC_TYPES,
		ADJUSTMENT_TYPES,
		MILESTONE_STATUSES,
		PROJECT_STATUSES
	} from '$lib/types';
	import { adjustmentTypeLabel, milestoneStatusMeta, projectStatusMeta } from '$lib/utils/labels';
	import type {
		AdjustmentCalcType,
		AdjustmentType,
		MilestoneStatus,
		ProjectStatus
	} from '$lib/types';

	interface ClientOption {
		id: string;
		name: string;
		company: string | null;
	}

	interface ProjectInitial {
		clientId?: string;
		name?: string;
		description?: string;
		notes?: string;
		startDate?: string;
		agreedDeliveryDate?: string;
		actualCompletionDate?: string;
		status?: ProjectStatus;
	}

	let {
		clients,
		initial = null,
		errors = {},
		action = '?/create',
		submitLabel = 'Create project',
		cancelHref = '/projects',
		withLines = true,
		withStatus = true,
		bare = false,
		successMessage = 'Project created.',
		onCancel,
		onDone
	}: {
		clients: ClientOption[];
		initial?: ProjectInitial | null;
		errors?: Record<string, string>;
		action?: string;
		submitLabel?: string;
		cancelHref?: string;
		withLines?: boolean;
		/**
		 * Settings owns the status through its own card, which also stamps the
		 * completion date. Two controls writing the same field would let a stale
		 * form submit quietly revert a status change.
		 */
		withStatus?: boolean;
		/**
		 * Drops the details card's own border and heading, for callers that
		 * already provide a card — otherwise the form nests a card inside one.
		 */
		bare?: boolean;
		successMessage?: string;
		onCancel?: () => void;
		onDone?: () => void;
	} = $props();

	interface ItemRow {
		name: string;
		description: string;
		quantity: string;
		unitPrice: string;
	}
	interface AdjustmentRow {
		label: string;
		type: AdjustmentType;
		calcType: AdjustmentCalcType;
		value: string;
	}
	interface MilestoneRow {
		name: string;
		dueDate: string;
		status: MilestoneStatus;
	}
	interface ScheduleRow {
		name: string;
		expectedAmount: string;
		dueDate: string;
	}

	let items = $state<ItemRow[]>([{ name: '', description: '', quantity: '1', unitPrice: '' }]);
	let adjustments = $state<AdjustmentRow[]>([]);
	let milestones = $state<MilestoneRow[]>([]);
	let schedules = $state<ScheduleRow[]>([]);

	/**
	 * Live preview only. It runs the exact same pure functions the server uses,
	 * so what the user sees while typing matches what gets stored — but the
	 * server always recalculates from the submitted records.
	 */
	const preview = $derived(
		calculateProjectFinancials(
			items
				.filter((row) => row.name.trim() !== '')
				.map((row) => ({
					quantity: Number(row.quantity) || 0,
					unitPriceCents: parseMoneyToCents(row.unitPrice) ?? 0
				})),
			adjustments
				.filter((row) => row.label.trim() !== '')
				.map((row) => ({
					label: row.label,
					type: row.type,
					calcType: row.calcType,
					valueBps: row.calcType === 'PERCENTAGE' ? (parsePercentToBps(row.value) ?? 0) : null,
					amountCents: row.calcType === 'FIXED' ? (parseMoneyToCents(row.value) ?? 0) : null
				})),
			[]
		)
	);

	const scheduledCents = $derived(
		schedules.reduce((sum, row) => sum + (parseMoneyToCents(row.expectedAmount) ?? 0), 0)
	);

	const inputClass = 'field';
	const smallInputClass = 'field';
</script>

<form
	method="POST"
	{action}
	use:enhanceFeedback={{ successMessage, onSuccess: onDone }}
	class="space-y-6"
>
	<div class={bare ? '' : 'rounded-xl border border-gray-200 bg-white p-4 shadow-sm md:p-5'}>
		{#if !bare}
			<h2 class="text-base font-semibold text-gray-900">Project details</h2>
		{/if}

		<div class={`grid gap-5 sm:grid-cols-2 ${bare ? '' : 'mt-4'}`}>
			<div>
				<label for="clientId" class="block text-sm font-medium text-gray-700">
					Client <span class="text-red-500">*</span>
				</label>
				<select
					id="clientId"
					name="clientId"
					required
					value={initial?.clientId ?? ''}
					class={inputClass}
					aria-invalid={errors.clientId ? 'true' : undefined}
					aria-describedby={errors.clientId ? 'clientId-error' : undefined}
				>
					<option value="" disabled>Select a client…</option>
					{#each clients as client}
						<option value={client.id}>
							{client.name}{client.company ? ` — ${client.company}` : ''}
						</option>
					{/each}
				</select>
				{#if errors.clientId}
					<p id="clientId-error" class="mt-1 text-sm text-red-600">{errors.clientId}</p>
				{/if}
			</div>

			<div>
				<label for="name" class="block text-sm font-medium text-gray-700">
					Project name <span class="text-red-500">*</span>
				</label>
				<input
					id="name"
					name="name"
					type="text"
					required
					maxlength="200"
					value={initial?.name ?? ''}
					class={inputClass}
					aria-invalid={errors.name ? 'true' : undefined}
					aria-describedby={errors.name ? 'name-error' : undefined}
				/>
				{#if errors.name}
					<p id="name-error" class="mt-1 text-sm text-red-600">{errors.name}</p>
				{/if}
			</div>
		</div>

		<div class="mt-5">
			<label for="description" class="block text-sm font-medium text-gray-700">Description</label>
			<textarea
				id="description"
				name="description"
				rows="2"
				maxlength="2000"
				class={inputClass}
				aria-describedby="description-hint"
				value={initial?.description ?? ''}></textarea>
			<p id="description-hint" class="mt-1 text-xs text-gray-500">
				Shown to the client on the public project page.
			</p>
		</div>

		<div class="mt-5 grid gap-5 sm:grid-cols-3">
			<div>
				<label for="startDate" class="block text-sm font-medium text-gray-700">Start date</label>
				<input
					id="startDate"
					name="startDate"
					type="date"
					value={initial?.startDate ?? ''}
					class={inputClass}
				/>
			</div>
			<div>
				<label for="agreedDeliveryDate" class="block text-sm font-medium text-gray-700">
					Agreed delivery date
				</label>
				<input
					id="agreedDeliveryDate"
					name="agreedDeliveryDate"
					type="date"
					value={initial?.agreedDeliveryDate ?? ''}
					class={inputClass}
					aria-invalid={errors.agreedDeliveryDate ? 'true' : undefined}
					aria-describedby={errors.agreedDeliveryDate ? 'delivery-error' : undefined}
				/>
				{#if errors.agreedDeliveryDate}
					<p id="delivery-error" class="mt-1 text-sm text-red-600">{errors.agreedDeliveryDate}</p>
				{/if}
			</div>
			{#if withStatus}
				<div>
					<label for="status" class="block text-sm font-medium text-gray-700">Status</label>
					<select id="status" name="status" value={initial?.status ?? 'DRAFT'} class={inputClass}>
						{#each PROJECT_STATUSES as status}
							<option value={status}>{projectStatusMeta(status).label}</option>
						{/each}
					</select>
				</div>
			{:else}
				<!-- The schema still requires the enum, so carry the current value. -->
				<input type="hidden" name="status" value={initial?.status ?? 'DRAFT'} />
			{/if}
		</div>

		{#if !withLines}
			<div class="mt-5">
				<label for="actualCompletionDate" class="block text-sm font-medium text-gray-700">
					Actual completion date
				</label>
				<input
					id="actualCompletionDate"
					name="actualCompletionDate"
					type="date"
					value={initial?.actualCompletionDate ?? ''}
					class={inputClass}
					aria-invalid={errors.actualCompletionDate ? 'true' : undefined}
					aria-describedby={errors.actualCompletionDate ? 'completion-error' : undefined}
				/>
				{#if errors.actualCompletionDate}
					<p id="completion-error" class="mt-1 text-sm text-red-600">
						{errors.actualCompletionDate}
					</p>
				{/if}
			</div>
		{:else}
			<input
				type="hidden"
				name="actualCompletionDate"
				value={initial?.actualCompletionDate ?? ''}
			/>
		{/if}

		<div class="mt-5">
			<label for="notes" class="block text-sm font-medium text-gray-700">Internal notes</label>
			<textarea
				id="notes"
				name="notes"
				rows="3"
				maxlength="5000"
				class={inputClass}
				aria-describedby="notes-hint"
				value={initial?.notes ?? ''}></textarea>
			<p id="notes-hint" class="mt-1 text-xs text-gray-500">
				Private. Never shown on the public project page.
			</p>
		</div>
	</div>

	{#if withLines}
		<div class="rounded-xl border border-gray-200 bg-white p-4 shadow-sm md:p-5">
			<div class="flex flex-wrap items-center justify-between gap-2">
				<div>
					<h2 class="text-base font-semibold text-gray-900">Pricing</h2>
					<p class="text-sm text-gray-500">Line items and adjustments make up the project total.</p>
				</div>
				<button
					type="button"
					onclick={() =>
						(items = [...items, { name: '', description: '', quantity: '1', unitPrice: '' }])}
					class="btn-quiet"
				>
					Add item
				</button>
			</div>

			<div class="mt-4 space-y-3">
				{#each items as item, index (index)}
					<div class="grid gap-2 sm:grid-cols-12">
						<div class="sm:col-span-5">
							<label class="sr-only" for={`itemName-${index}`}>Item name</label>
							<input
								id={`itemName-${index}`}
								name="itemName"
								type="text"
								placeholder="e.g. App development"
								bind:value={items[index].name}
								class={smallInputClass}
							/>
						</div>
						<div class="sm:col-span-3">
							<label class="sr-only" for={`itemDescription-${index}`}>Item description</label>
							<input
								id={`itemDescription-${index}`}
								name="itemDescription"
								type="text"
								placeholder="Description (optional)"
								bind:value={items[index].description}
								class={smallInputClass}
							/>
						</div>
						<div class="sm:col-span-1">
							<label class="sr-only" for={`itemQuantity-${index}`}>Quantity</label>
							<input
								id={`itemQuantity-${index}`}
								name="itemQuantity"
								type="number"
								min="1"
								step="1"
								bind:value={items[index].quantity}
								class={smallInputClass}
							/>
						</div>
						<div class="sm:col-span-2">
							<label class="sr-only" for={`itemUnitPrice-${index}`}>Unit price</label>
							<input
								id={`itemUnitPrice-${index}`}
								name="itemUnitPrice"
								type="text"
								inputmode="decimal"
								placeholder="₱0.00"
								bind:value={items[index].unitPrice}
								class={smallInputClass}
							/>
						</div>
						<div class="flex items-center sm:col-span-1">
							<button
								type="button"
								onclick={() => (items = items.filter((_, i) => i !== index))}
								class="w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm text-gray-500 hover:bg-red-50 hover:text-red-600"
								aria-label={`Remove item ${index + 1}`}
							>
								Remove
							</button>
						</div>
					</div>
				{/each}
				{#if items.length === 0}
					<p class="text-sm text-gray-500">No line items. The project total will be ₱0.00.</p>
				{/if}
			</div>

			<div
				class="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-gray-200 pt-4"
			>
				<h3 class="text-sm font-semibold text-gray-900">Adjustments</h3>
				<button
					type="button"
					onclick={() =>
						(adjustments = [
							...adjustments,
							{ label: '', type: 'DISCOUNT', calcType: 'PERCENTAGE', value: '' }
						])}
					class="btn-quiet"
				>
					Add adjustment
				</button>
			</div>

			<div class="mt-3 space-y-3">
				{#each adjustments as adjustment, index (index)}
					<div class="grid gap-2 sm:grid-cols-12">
						<div class="sm:col-span-4">
							<label class="sr-only" for={`adjustmentLabel-${index}`}>Adjustment label</label>
							<input
								id={`adjustmentLabel-${index}`}
								name="adjustmentLabel"
								type="text"
								placeholder="e.g. Rush fee"
								bind:value={adjustments[index].label}
								class={smallInputClass}
							/>
						</div>
						<div class="sm:col-span-3">
							<label class="sr-only" for={`adjustmentType-${index}`}>Adjustment type</label>
							<select
								id={`adjustmentType-${index}`}
								name="adjustmentType"
								bind:value={adjustments[index].type}
								class={smallInputClass}
							>
								{#each ADJUSTMENT_TYPES as type}
									<option value={type}>{adjustmentTypeLabel(type)}</option>
								{/each}
							</select>
						</div>
						<div class="sm:col-span-2">
							<label class="sr-only" for={`adjustmentCalcType-${index}`}>Calculation</label>
							<select
								id={`adjustmentCalcType-${index}`}
								name="adjustmentCalcType"
								bind:value={adjustments[index].calcType}
								class={smallInputClass}
							>
								{#each ADJUSTMENT_CALC_TYPES as calcType}
									<option value={calcType}>{calcType === 'PERCENTAGE' ? '%' : 'Fixed ₱'}</option>
								{/each}
							</select>
						</div>
						<div class="sm:col-span-2">
							<label class="sr-only" for={`adjustmentValue-${index}`}>Value</label>
							<input
								id={`adjustmentValue-${index}`}
								name="adjustmentValue"
								type="text"
								inputmode="decimal"
								placeholder={adjustments[index].calcType === 'PERCENTAGE' ? '2' : '₱0.00'}
								bind:value={adjustments[index].value}
								class={smallInputClass}
							/>
						</div>
						<div class="flex items-center sm:col-span-1">
							<button
								type="button"
								onclick={() => (adjustments = adjustments.filter((_, i) => i !== index))}
								class="w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm text-gray-500 hover:bg-red-50 hover:text-red-600"
								aria-label={`Remove adjustment ${index + 1}`}
							>
								Remove
							</button>
						</div>
					</div>
				{/each}
				{#if adjustments.length === 0}
					<p class="text-sm text-gray-500">No rush fees, discounts, or taxes yet.</p>
				{/if}
			</div>

			<dl class="mt-5 space-y-1 rounded-lg bg-gray-50 p-4 text-sm">
				<div class="flex justify-between">
					<dt class="text-gray-600">Subtotal</dt>
					<dd class="num font-medium">{formatMoney(preview.subtotalCents)}</dd>
				</div>
				{#if preview.chargesCents > 0}
					<div class="flex justify-between">
						<dt class="text-gray-600">Additional charges</dt>
						<dd class="num font-medium">+{formatMoney(preview.chargesCents)}</dd>
					</div>
				{/if}
				{#if preview.discountsCents > 0}
					<div class="flex justify-between">
						<dt class="text-gray-600">Discounts</dt>
						<dd class="num font-medium text-green-700">
							-{formatMoney(preview.discountsCents)}
						</dd>
					</div>
				{/if}
				<div class="flex justify-between border-t border-gray-200 pt-1">
					<dt class="font-semibold text-gray-900">Total</dt>
					<dd class="num font-bold">{formatMoney(preview.totalCents)}</dd>
				</div>
			</dl>
		</div>

		<div class="rounded-xl border border-gray-200 bg-white p-4 shadow-sm md:p-5">
			<div class="flex flex-wrap items-center justify-between gap-2">
				<div>
					<h2 class="text-base font-semibold text-gray-900">Milestones</h2>
					<p class="text-sm text-gray-500">Progress is calculated from completed milestones.</p>
				</div>
				<button
					type="button"
					onclick={() =>
						(milestones = [...milestones, { name: '', dueDate: '', status: 'PENDING' }])}
					class="btn-quiet"
				>
					Add milestone
				</button>
			</div>

			<div class="mt-4 space-y-3">
				{#each milestones as milestone, index (index)}
					<div class="grid gap-2 sm:grid-cols-12">
						<div class="sm:col-span-6">
							<label class="sr-only" for={`milestoneName-${index}`}>Milestone name</label>
							<input
								id={`milestoneName-${index}`}
								name="milestoneName"
								type="text"
								placeholder="e.g. UI/UX"
								bind:value={milestones[index].name}
								class={smallInputClass}
							/>
						</div>
						<div class="sm:col-span-3">
							<label class="sr-only" for={`milestoneDueDate-${index}`}>Due date</label>
							<input
								id={`milestoneDueDate-${index}`}
								name="milestoneDueDate"
								type="date"
								bind:value={milestones[index].dueDate}
								class={smallInputClass}
							/>
						</div>
						<div class="sm:col-span-2">
							<label class="sr-only" for={`milestoneStatus-${index}`}>Status</label>
							<select
								id={`milestoneStatus-${index}`}
								name="milestoneStatus"
								bind:value={milestones[index].status}
								class={smallInputClass}
							>
								{#each MILESTONE_STATUSES as status}
									<option value={status}>{milestoneStatusMeta(status).label}</option>
								{/each}
							</select>
						</div>
						<div class="flex items-center sm:col-span-1">
							<button
								type="button"
								onclick={() => (milestones = milestones.filter((_, i) => i !== index))}
								class="w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm text-gray-500 hover:bg-red-50 hover:text-red-600"
								aria-label={`Remove milestone ${index + 1}`}
							>
								Remove
							</button>
						</div>
					</div>
				{/each}
				{#if milestones.length === 0}
					<p class="text-sm text-gray-500">
						No milestones yet. Progress will show as “Not configured”.
					</p>
				{/if}
			</div>
		</div>

		<div class="rounded-xl border border-gray-200 bg-white p-4 shadow-sm md:p-5">
			<div class="flex flex-wrap items-center justify-between gap-2">
				<div>
					<h2 class="text-base font-semibold text-gray-900">Payment schedule</h2>
					<p class="text-sm text-gray-500">
						Optional. Payments are matched against it automatically.
					</p>
				</div>
				<button
					type="button"
					onclick={() =>
						(schedules = [...schedules, { name: '', expectedAmount: '', dueDate: '' }])}
					class="btn-quiet"
				>
					Add schedule entry
				</button>
			</div>

			<div class="mt-4 space-y-3">
				{#each schedules as schedule, index (index)}
					<div class="grid gap-2 sm:grid-cols-12">
						<div class="sm:col-span-6">
							<label class="sr-only" for={`scheduleName-${index}`}>Schedule name</label>
							<input
								id={`scheduleName-${index}`}
								name="scheduleName"
								type="text"
								placeholder="e.g. Down payment"
								bind:value={schedules[index].name}
								class={smallInputClass}
							/>
						</div>
						<div class="sm:col-span-3">
							<label class="sr-only" for={`scheduleAmount-${index}`}>Expected amount</label>
							<input
								id={`scheduleAmount-${index}`}
								name="scheduleAmount"
								type="text"
								inputmode="decimal"
								placeholder="₱0.00"
								bind:value={schedules[index].expectedAmount}
								class={smallInputClass}
							/>
						</div>
						<div class="sm:col-span-2">
							<label class="sr-only" for={`scheduleDueDate-${index}`}>Due date</label>
							<input
								id={`scheduleDueDate-${index}`}
								name="scheduleDueDate"
								type="date"
								bind:value={schedules[index].dueDate}
								class={smallInputClass}
							/>
						</div>
						<div class="flex items-center sm:col-span-1">
							<button
								type="button"
								onclick={() => (schedules = schedules.filter((_, i) => i !== index))}
								class="w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm text-gray-500 hover:bg-red-50 hover:text-red-600"
								aria-label={`Remove schedule entry ${index + 1}`}
							>
								Remove
							</button>
						</div>
					</div>
				{/each}
				{#if schedules.length > 0}
					<p
						class={`text-sm ${
							scheduledCents === preview.totalCents ? 'text-gray-500' : 'text-amber-700'
						}`}
					>
						Scheduled {formatMoney(scheduledCents)} of {formatMoney(preview.totalCents)}
						{#if scheduledCents !== preview.totalCents}
							— the schedule does not add up to the project total.
						{/if}
					</p>
				{:else}
					<p class="text-sm text-gray-500">No payment schedule. You can add one later.</p>
				{/if}
			</div>
		</div>
	{/if}

	{#if errors._}
		<p
			role="alert"
			class="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
		>
			{errors._}
		</p>
	{/if}

	<div class="flex items-center justify-end gap-3">
		{#if onCancel}
			<button type="button" onclick={onCancel} class="btn-quiet btn-lg">Cancel</button>
		{:else}
			<a href={cancelHref} class="btn-quiet btn-lg">Cancel</a>
		{/if}
		<button type="submit" class="btn-primary btn-lg">
			{submitLabel}
		</button>
	</div>
</form>
