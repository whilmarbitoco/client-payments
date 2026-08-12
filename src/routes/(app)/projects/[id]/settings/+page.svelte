<script lang="ts">
	import { titleFor } from '$lib/app';
	import Badge from '$lib/components/Badge.svelte';
	import ProjectForm from '$lib/components/ProjectForm.svelte';
	import SectionCard from '$lib/components/SectionCard.svelte';
	import { confirmSubmit } from '$lib/utils/confirm-action';
	import { enhanceFeedback } from '$lib/utils/enhance';
	import { toast } from '$lib/stores/toast';
	import { projectStatusMeta } from '$lib/utils/labels';

	let { data, form } = $props();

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

	const statusActions = [
		{ value: 'ACTIVE', label: 'Mark active' },
		{ value: 'ON_HOLD', label: 'Put on hold' },
		{ value: 'COMPLETED', label: 'Mark completed' },
		{ value: 'CANCELLED', label: 'Cancel project' }
	];

	const currentStatus = $derived(projectStatusMeta(data.project.status));
</script>

<svelte:head><title>{titleFor(`${data.project.name} settings`)}</title></svelte:head>

<div class="mx-auto max-w-3xl">
	<nav class="text-xs text-gray-500" aria-label="Breadcrumb">
		<a href="/projects" class="hover:text-gray-900">Projects</a>
		<span aria-hidden="true" class="px-1">/</span>
		<a href="/projects/{data.project.id}" class="hover:text-gray-900">{data.project.name}</a>
		<span aria-hidden="true" class="px-1">/</span>
		<span class="text-gray-700">Settings</span>
	</nav>

	<header class="mt-3 flex flex-wrap items-center justify-between gap-3">
		<h1 class="text-[1.75rem] leading-tight font-semibold text-gray-900">Project settings</h1>
		<Badge label={currentStatus.label} variant={currentStatus.variant} />
	</header>
	<p class="mt-1.5 text-sm text-gray-500">
		Pricing, payments, milestones and files stay on the
		<a href="/projects/{data.project.id}" class="font-medium text-blue-700 hover:text-blue-800">
			project page
		</a>.
	</p>

	<div class="mt-7 space-y-5">
		<SectionCard title="Details" id="details">
			<div class="p-4 md:p-5">
				<ProjectForm
					clients={data.clients}
					initial={data.project}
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

		<SectionCard
			title="Client link"
			id="sharing"
			description="A read-only page you can send to the client."
		>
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
					{#if data.project.status === 'DRAFT' || data.project.status === 'CANCELLED'}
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

		<SectionCard title="Delete project">
			<div class="p-4">
				{#if data.hasActivePayments}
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
</div>
