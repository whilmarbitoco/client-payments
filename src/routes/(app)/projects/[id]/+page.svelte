<script lang="ts">
	import Badge from '$lib/components/Badge.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import FinancialSummary from '$lib/components/FinancialSummary.svelte';
	import Modal from '$lib/components/Modal.svelte';
	import ProgressBar from '$lib/components/ProgressBar.svelte';
	import SectionCard from '$lib/components/SectionCard.svelte';
	import { enhanceFeedback } from '$lib/utils/enhance';
	import { formatDate } from '$lib/utils/dates';
	import { formatBps, formatMoney } from '$lib/utils/money';
	import { ADJUSTMENT_CALC_TYPES, ADJUSTMENT_TYPES } from '$lib/types';
	import { adjustmentTypeLabel, collectionNote } from '$lib/utils/labels';

	let { data } = $props();

	const project = $derived(data.project);

	type Item = (typeof data.items)[number];
	type Adjustment = (typeof data.adjustments)[number];

	let itemModal = $state<{ open: boolean; row: Item | null }>({ open: false, row: null });
	let adjustmentModal = $state<{ open: boolean; row: Adjustment | null }>({
		open: false,
		row: null
	});

	function centsToInput(cents: number): string {
		return (cents / 100).toFixed(2);
	}
</script>

<div class="grid gap-5 lg:grid-cols-3">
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
	</div>

	<div class="space-y-5 self-start lg:sticky lg:top-6">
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

		<SectionCard title="Client link">
			<div class="flex items-center justify-between gap-3 p-4">
				<Badge
					label={data.publicUrl ? 'Sharing is on' : 'Sharing is off'}
					variant={data.publicUrl ? 'green' : 'gray'}
					size="sm"
				/>
				<a
					href="/projects/{project.id}/settings#sharing"
					class="text-xs font-medium text-blue-700 hover:text-blue-800"
				>
					Manage
				</a>
			</div>
		</SectionCard>

		<SectionCard title="Internal notes" description="Only you can see these.">
			<div class="p-4 text-sm text-gray-700">
				{#if project.notes}
					<p class="whitespace-pre-wrap">{project.notes}</p>
				{:else}
					<p class="text-gray-500">Nothing noted yet.</p>
				{/if}
				<a
					href="/projects/{project.id}/settings#notes"
					class="mt-3 inline-block text-xs font-medium text-blue-700 hover:text-blue-800"
				>
					Edit notes
				</a>
			</div>
		</SectionCard>
	</div>
</div>

<Modal
	bind:open={itemModal.open}
	title={itemModal.row ? 'Edit pricing item' : 'Add pricing item'}
	description="The amount is always quantity × unit price."
>
	{#key itemModal.row?.id}
		<form
			method="POST"
			action={itemModal.row
				? `/projects/${project.id}?/updateItem`
				: `/projects/${project.id}?/addItem`}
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
						formaction="/projects/{project.id}?/deleteItem"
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
			action={adjustmentModal.row
				? `/projects/${project.id}?/updateAdjustment`
				: `/projects/${project.id}?/addAdjustment`}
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
						formaction="/projects/{project.id}?/deleteAdjustment"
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
