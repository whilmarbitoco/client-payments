<script lang="ts">
	import Badge from '$lib/components/Badge.svelte';
	import ProjectForm from '$lib/components/ProjectForm.svelte';
	import SectionCard from '$lib/components/SectionCard.svelte';
	import { confirmSubmit } from '$lib/utils/confirm-action';
	import { enhanceFeedback } from '$lib/utils/enhance';

	let { data, form } = $props();

	const initial = $derived({
		clientId: data.project.clientId,
		name: data.project.name,
		description: data.project.description ?? '',
		notes: data.project.notes ?? '',
		startDate: data.project.startDate ?? '',
		agreedDeliveryDate: data.project.agreedDeliveryDate ?? '',
		actualCompletionDate: data.project.actualCompletionDate ?? '',
		status: data.project.status
	});

	const statusActions = [
		{ value: 'ACTIVE', label: 'Mark active' },
		{ value: 'ON_HOLD', label: 'Put on hold' },
		{ value: 'COMPLETED', label: 'Mark completed' },
		{ value: 'CANCELLED', label: 'Cancel project' }
	];

	const hasActivePayments = $derived(data.payments.some((payment) => payment.status === 'ACTIVE'));
</script>

<div class="mx-auto max-w-3xl space-y-5">
	<SectionCard title="Details" id="details">
		<div class="p-4 md:p-5">
			<ProjectForm
				clients={data.clients}
				{initial}
				errors={form?.errors ?? {}}
				action="?/update"
				submitLabel="Save changes"
				cancelHref={`/projects/${data.project.id}`}
				withLines={false}
				withStatus={false}
				successMessage="Project updated."
			/>
		</div>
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
				<form
					method="POST"
					action="?/deleteProject"
					use:confirmSubmit={{
						title: 'Delete this project?',
						message: `“${data.project.name}” and everything attached to it will be removed for good.`,
						confirmLabel: 'Delete project'
					}}
					use:enhanceFeedback={{ errorMessage: 'This project could not be deleted.' }}
					class="mt-3"
				>
					<button type="submit" class="btn-danger">Delete project</button>
				</form>
			{/if}
		</div>
	</SectionCard>
</div>
