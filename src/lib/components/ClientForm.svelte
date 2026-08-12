<script lang="ts">
	import { enhanceFeedback } from '$lib/utils/enhance';

	interface ClientFormValues {
		name: string;
		company: string;
		email: string;
		phone: string;
		address: string;
		notes: string;
	}

	let {
		action = '?/create',
		initial = null,
		submitLabel = 'Create client',
		cancelHref = '/clients',
		onCancel,
		onDone
	}: {
		action?: string;
		initial?: Partial<ClientFormValues> | null;
		submitLabel?: string;
		cancelHref?: string;
		onCancel?: () => void;
		onDone?: () => void;
	} = $props();

	let form = $state<HTMLFormElement>();
</script>

<form
	method="POST"
	{action}
	bind:this={form}
	use:enhanceFeedback={{
		successMessage: submitLabel === 'Save changes' ? 'Client updated.' : 'Client created.',
		onSuccess: onDone
	}}
	class="space-y-5"
>
	<div class="grid grid-cols-1 gap-5 sm:grid-cols-2">
		<div>
			<label for="name" class="block text-sm font-medium text-gray-700">
				Name <span class="text-red-500">*</span>
			</label>
			<input
				id="name"
				name="name"
				type="text"
				required
				maxlength="200"
				value={initial?.name ?? ''}
				autocomplete="off"
				class="field mt-1 w-full"
			/>
		</div>
		<div>
			<label for="company" class="block text-sm font-medium text-gray-700">Company</label>
			<input
				id="company"
				name="company"
				type="text"
				maxlength="200"
				value={initial?.company ?? ''}
				autocomplete="organization"
				class="field mt-1 w-full"
			/>
		</div>
	</div>

	<div class="grid grid-cols-1 gap-5 sm:grid-cols-2">
		<div>
			<label for="email" class="block text-sm font-medium text-gray-700">Email</label>
			<input
				id="email"
				name="email"
				type="email"
				maxlength="200"
				value={initial?.email ?? ''}
				autocomplete="email"
				class="field mt-1 w-full"
			/>
		</div>
		<div>
			<label for="phone" class="block text-sm font-medium text-gray-700">Phone</label>
			<input
				id="phone"
				name="phone"
				type="tel"
				maxlength="50"
				value={initial?.phone ?? ''}
				autocomplete="tel"
				class="field mt-1 w-full"
			/>
		</div>
	</div>

	<div>
		<label for="address" class="block text-sm font-medium text-gray-700">Address</label>
		<input
			id="address"
			name="address"
			type="text"
			maxlength="500"
			value={initial?.address ?? ''}
			autocomplete="street-address"
			class="field mt-1 w-full"
		/>
	</div>

	<div>
		<label for="notes" class="block text-sm font-medium text-gray-700">Notes</label>
		<textarea
			id="notes"
			name="notes"
			rows="3"
			maxlength="2000"
			value={initial?.notes ?? ''}
			class="field mt-1 w-full"></textarea>
	</div>

	<div class="flex items-center justify-end gap-3 pt-2">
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
