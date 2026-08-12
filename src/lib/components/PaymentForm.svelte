<script lang="ts">
	import { untrack } from 'svelte';
	import { enhanceFeedback } from '$lib/utils/enhance';
	import { PAYMENT_METHODS, PAYMENT_TYPES } from '$lib/types';
	import { paymentMethodLabel, paymentTypeLabel } from '$lib/utils/labels';
	import { MAX_FILE_BYTES } from '$lib/validation/files';
	import type { PaymentMethod, PaymentType } from '$lib/types';

	interface PaymentInitial {
		id?: string;
		paymentDate?: string;
		amount?: string;
		method?: PaymentMethod;
		type?: PaymentType;
		reference?: string | null;
		description?: string | null;
		payerName?: string | null;
		notes?: string | null;
		visiblePublicly?: boolean;
		showPayer?: boolean;
		showReference?: boolean;
		showProof?: boolean;
	}

	let {
		action,
		today,
		initial = null,
		submitLabel = 'Record payment',
		successMessage = 'Payment recorded.',
		withProofUpload = true,
		onCancel,
		onDone
	}: {
		action: string;
		today: string;
		initial?: PaymentInitial | null;
		submitLabel?: string;
		successMessage?: string;
		withProofUpload?: boolean;
		onCancel?: () => void;
		onDone?: () => void;
	} = $props();

	const uid = $props.id();
	// Initial value only: the toggle is owned by the form once it is open.
	let visiblePublicly = $state(untrack(() => initial?.visiblePublicly ?? false));

	const inputClass = 'field';
	const checkboxClass = 'h-5 w-5 rounded border-gray-300 text-blue-600 focus:ring-blue-500';
</script>

<form
	method="POST"
	{action}
	enctype="multipart/form-data"
	use:enhanceFeedback={{ successMessage, onSuccess: onDone }}
	class="space-y-5"
>
	{#if initial?.id}
		<input type="hidden" name="paymentId" value={initial.id} />
	{/if}

	<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
		<div>
			<label for={`${uid}-paymentDate`} class="block text-sm font-medium text-gray-700">
				Payment date <span class="text-red-500">*</span>
			</label>
			<input
				id={`${uid}-paymentDate`}
				name="paymentDate"
				type="date"
				required
				value={initial?.paymentDate ?? today}
				class={inputClass}
			/>
		</div>
		<div>
			<label for={`${uid}-amount`} class="block text-sm font-medium text-gray-700">
				Amount <span class="text-red-500">*</span>
			</label>
			<input
				id={`${uid}-amount`}
				name="amount"
				type="text"
				inputmode="decimal"
				required
				placeholder="₱0.00"
				value={initial?.amount ?? ''}
				class={inputClass}
			/>
		</div>
	</div>

	<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
		<div>
			<label for={`${uid}-method`} class="block text-sm font-medium text-gray-700">Method</label>
			<select
				id={`${uid}-method`}
				name="method"
				value={initial?.method ?? 'GCASH'}
				class={inputClass}
			>
				{#each PAYMENT_METHODS as method}
					<option value={method}>{paymentMethodLabel(method)}</option>
				{/each}
			</select>
		</div>
		<div>
			<label for={`${uid}-type`} class="block text-sm font-medium text-gray-700">Type</label>
			<select
				id={`${uid}-type`}
				name="type"
				value={initial?.type ?? 'DOWN_PAYMENT'}
				class={inputClass}
				aria-describedby={`${uid}-type-hint`}
			>
				{#each PAYMENT_TYPES as type}
					<option value={type}>{paymentTypeLabel(type)}</option>
				{/each}
			</select>
			<p id={`${uid}-type-hint`} class="mt-1 text-xs text-gray-500">
				Refunds are subtracted from the amount paid.
			</p>
		</div>
	</div>

	<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
		<div>
			<label for={`${uid}-reference`} class="block text-sm font-medium text-gray-700">
				Reference number
			</label>
			<input
				id={`${uid}-reference`}
				name="reference"
				type="text"
				maxlength="120"
				value={initial?.reference ?? ''}
				class={inputClass}
			/>
		</div>
		<div>
			<label for={`${uid}-payerName`} class="block text-sm font-medium text-gray-700">Paid by</label
			>
			<input
				id={`${uid}-payerName`}
				name="payerName"
				type="text"
				maxlength="200"
				value={initial?.payerName ?? ''}
				class={inputClass}
			/>
		</div>
	</div>

	<div>
		<label for={`${uid}-description`} class="block text-sm font-medium text-gray-700">
			Description
		</label>
		<input
			id={`${uid}-description`}
			name="description"
			type="text"
			maxlength="500"
			value={initial?.description ?? ''}
			class={inputClass}
		/>
	</div>

	<div>
		<label for={`${uid}-notes`} class="block text-sm font-medium text-gray-700">
			Internal notes
		</label>
		<textarea
			id={`${uid}-notes`}
			name="notes"
			rows="2"
			maxlength="2000"
			class={inputClass}
			aria-describedby={`${uid}-notes-hint`}
			value={initial?.notes ?? ''}></textarea>
		<p id={`${uid}-notes-hint`} class="mt-1 text-xs text-gray-500">
			Private. Never shown to the client.
		</p>
	</div>

	{#if withProofUpload}
		<div>
			<label for={`${uid}-proof`} class="block text-sm font-medium text-gray-700">
				Payment proof
			</label>
			<input
				id={`${uid}-proof`}
				name="proof"
				type="file"
				accept="image/jpeg,image/png,image/webp,image/gif,application/pdf"
				aria-describedby={`${uid}-proof-hint`}
				class="mt-1 block w-full text-sm text-gray-600 file:mr-3 file:rounded-lg file:border-0 file:bg-gray-100 file:px-3 file:py-2 file:text-sm file:font-medium file:text-gray-700 hover:file:bg-gray-200"
			/>
			<p id={`${uid}-proof-hint`} class="mt-1 text-xs text-gray-500">
				Optional. JPEG, PNG, WebP, GIF, or PDF up to {Math.round(MAX_FILE_BYTES / (1024 * 1024))} MB.
			</p>
		</div>
	{/if}

	<fieldset class="rounded-lg border border-gray-200 p-4">
		<legend class="px-1 text-sm font-medium text-gray-700">Client visibility</legend>
		<p class="text-xs text-gray-500">
			Nothing here appears on the public page unless you turn it on.
		</p>
		<div class="mt-3 space-y-2">
			<label class="flex min-h-8 items-center gap-2 text-sm text-gray-700">
				<input
					type="checkbox"
					name="visiblePublicly"
					bind:checked={visiblePublicly}
					class={checkboxClass}
				/>
				Show this payment on the public project page
			</label>
			<div class="ml-6 space-y-2" class:opacity-50={!visiblePublicly}>
				<label class="flex min-h-8 items-center gap-2 text-sm text-gray-700">
					<input
						type="checkbox"
						name="showPayer"
						checked={initial?.showPayer ?? false}
						disabled={!visiblePublicly}
						class={checkboxClass}
					/>
					Show who paid
				</label>
				<label class="flex min-h-8 items-center gap-2 text-sm text-gray-700">
					<input
						type="checkbox"
						name="showReference"
						checked={initial?.showReference ?? false}
						disabled={!visiblePublicly}
						class={checkboxClass}
					/>
					Show the reference number
				</label>
				<label class="flex min-h-8 items-center gap-2 text-sm text-gray-700">
					<input
						type="checkbox"
						name="showProof"
						checked={initial?.showProof ?? false}
						disabled={!visiblePublicly}
						class={checkboxClass}
					/>
					Let the client view the payment proof
				</label>
			</div>
		</div>
	</fieldset>

	<div class="flex items-center justify-end gap-3">
		{#if onCancel}
			<button type="button" onclick={onCancel} class="btn-quiet btn-lg"> Cancel </button>
		{/if}
		<button type="submit" class="btn-primary btn-lg">
			{submitLabel}
		</button>
	</div>
</form>
