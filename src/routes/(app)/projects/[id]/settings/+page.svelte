<script lang="ts">
	import Modal from '$lib/components/Modal.svelte';
	import ProjectForm from '$lib/components/ProjectForm.svelte';
	import SectionCard from '$lib/components/SectionCard.svelte';
	import { enhanceFeedback } from '$lib/utils/enhance';
	import { formatDate } from '$lib/utils/dates';

	let { data, form } = $props();

	const initial = $derived({
		clientId: data.project.clientId,
		name: data.project.name,
		description: data.project.description ?? '',
		startDate: data.project.startDate ?? '',
		agreedDeliveryDate: data.project.agreedDeliveryDate ?? '',
		actualCompletionDate: data.project.actualCompletionDate ?? '',
		status: data.project.status
	});

	const clientName = $derived(
		data.clients.find((client) => client.id === data.project.clientId)?.name ?? '—'
	);

	/** Details read as text until you ask to change them. */
	let editing = $state(false);

	/** A failed save must not drop you back to reading and lose the messages. */
	$effect(() => {
		if (form?.errors && Object.keys(form.errors).length > 0) editing = true;
	});

	const statusActions = [
		{ value: 'ACTIVE', label: 'Mark active' },
		{ value: 'ON_HOLD', label: 'Put on hold' },
		{ value: 'COMPLETED', label: 'Mark completed' },
		{ value: 'CANCELLED', label: 'Cancel project' }
	];

	const hasActivePayments = $derived(data.payments.some((payment) => payment.status === 'ACTIVE'));

	let deleteOpen = $state(false);
	let typedName = $state('');
	const nameMatches = $derived(typedName.trim() === data.project.name);
</script>

<div class="mx-auto max-w-3xl space-y-5">
	<SectionCard title="Details" id="details">
		{#snippet actions()}
			{#if !editing}
				<button type="button" class="btn-quiet" onclick={() => (editing = true)}>Edit</button>
			{/if}
		{/snippet}

		{#if editing}
			<div class="p-4 md:p-5">
				<ProjectForm
					clients={data.clients}
					{initial}
					errors={form?.errors ?? {}}
					action="?/update"
					submitLabel="Save changes"
					withLines={false}
					withStatus={false}
					bare
					successMessage="Project updated."
					onCancel={() => (editing = false)}
					onDone={() => (editing = false)}
				/>
			</div>
		{:else}
			<dl class="divide-y divide-gray-100 text-sm">
				{#each [['Client', clientName], ['Name', data.project.name], ['Description', data.project.description || '—']] as [label, value]}
					<div class="flex justify-between gap-6 px-4 py-2.5 md:px-5">
						<dt class="text-gray-500">{label}</dt>
						<dd class="text-right text-gray-900">{value}</dd>
					</div>
				{/each}
				{#each [['Start date', data.project.startDate], ['Agreed delivery', data.project.agreedDeliveryDate], ['Completed', data.project.actualCompletionDate]] as [label, value]}
					<div class="flex justify-between gap-6 px-4 py-2.5 md:px-5">
						<dt class="text-gray-500">{label}</dt>
						<dd class="num text-right text-gray-900">{formatDate(value)}</dd>
					</div>
				{/each}
			</dl>
		{/if}
	</SectionCard>

	<SectionCard title="Status" description="Completing a project stamps its completion date.">
		<div class="flex flex-wrap gap-2 p-4">
			{#each statusActions as action}
				{#if data.project.status !== action.value}
					<form
						method="POST"
						action="?/setStatus"
						use:enhanceFeedback={{ successMessage: 'Project status updated.' }}
					>
						<input type="hidden" name="status" value={action.value} />
						<button type="submit" class={action.value === 'CANCELLED' ? 'btn-danger' : 'btn-quiet'}>
							{action.label}
						</button>
					</form>
				{/if}
			{/each}
		</div>
	</SectionCard>

	<SectionCard title="Delete project">
		<div class="p-4">
			{#if hasActivePayments}
				<p class="text-sm text-gray-600">
					This project has recorded payments, so it cannot be deleted — cancel it instead and its
					financial history survives.
				</p>
			{:else}
				<p class="text-sm text-gray-600">
					Deleting removes the pricing, milestones and files for good.
				</p>
				<button type="button" class="btn-danger mt-3" onclick={() => (deleteOpen = true)}>
					Delete project
				</button>
			{/if}
		</div>
	</SectionCard>
</div>

<Modal bind:open={deleteOpen} title="Delete project" size="sm">
	<form
		method="POST"
		action="?/deleteProject"
		use:enhanceFeedback={{ errorMessage: 'This project could not be deleted.' }}
		class="space-y-4"
	>
		<p class="text-sm text-gray-600">
			This removes the pricing, milestones and files for good. To confirm, type
			<span class="font-medium text-gray-900">{data.project.name}</span> below.
		</p>

		<div>
			<label for="confirm-name" class="mb-1 block text-sm font-medium text-gray-700">
				Project name
			</label>
			<!-- Convenience only; the server compares the name before deleting. -->
			<input
				id="confirm-name"
				name="confirmName"
				bind:value={typedName}
				autocomplete="off"
				class="field"
			/>
		</div>

		<div class="flex justify-end gap-2">
			<button type="button" class="btn-quiet" onclick={() => (deleteOpen = false)}>Cancel</button>
			<button type="submit" class="btn-danger" disabled={!nameMatches}>
				Delete this project
			</button>
		</div>
	</form>
</Modal>
