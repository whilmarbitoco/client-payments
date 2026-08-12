<script lang="ts">
	import Badge from '$lib/components/Badge.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import Modal from '$lib/components/Modal.svelte';
	import SectionCard from '$lib/components/SectionCard.svelte';
	import Timeline from '$lib/components/Timeline.svelte';
	import { confirmSubmit } from '$lib/utils/confirm-action';
	import { enhanceFeedback } from '$lib/utils/enhance';
	import { formatDateTime } from '$lib/utils/dates';
	import { FILE_CATEGORIES } from '$lib/types';
	import { fileCategoryLabel, formatBytes } from '$lib/utils/labels';

	let { data } = $props();

	const project = $derived(data.project);

	let uploadModal = $state(false);
</script>

<div class="grid grid-cols-1 gap-5 lg:grid-cols-2">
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
								action="/projects/{project.id}?/deleteFile"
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

<Modal
	bind:open={uploadModal}
	title="Upload file"
	description="JPEG, PNG, WebP, GIF, or PDF up to 10 MB."
>
	<form
		method="POST"
		action="/projects/{project.id}?/uploadFile"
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
		<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
