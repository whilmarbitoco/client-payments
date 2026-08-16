<script lang="ts">
	import Badge from '$lib/components/Badge.svelte';
	import Modal from '$lib/components/Modal.svelte';
	import SectionCard from '$lib/components/SectionCard.svelte';
	import StatCard from '$lib/components/StatCard.svelte';
	import { confirmSubmit } from '$lib/utils/confirm-action';
	import { enhanceFeedback } from '$lib/utils/enhance';
	import { formatDateTime } from '$lib/utils/dates';
	import { formatMoney } from '$lib/utils/money';
	import { formatBytes } from '$lib/utils/bytes';

	let { data, form } = $props();
	const account = $derived(data.account);
	const stats = $derived(account.stats);

	let showSuspend = $state(false);
	let typedEmail = $state('');

	// Delete has its own typed value so confirming one action never arms the other.
	let showDelete = $state(false);
	let deleteTypedEmail = $state('');

	// Convenience only: the server checks the typed value again in every case.
	const emailMatches = $derived(
		typedEmail.trim().toLowerCase() === account.email.trim().toLowerCase()
	);
	const deleteMatches = $derived(
		deleteTypedEmail.trim().toLowerCase() === account.email.trim().toLowerCase()
	);

	const providerLabels: Record<string, string> = {
		credential: 'Password',
		google: 'Google'
	};

	const providers = $derived(
		account.providers.length === 0
			? '—'
			: account.providers.map((id) => providerLabels[id] ?? id).join(', ')
	);
</script>

<p class="text-sm text-gray-500">
	<a href="/admin/accounts" class="tap hover:text-blue-600">Accounts</a>
</p>

<div class="mt-2 flex flex-wrap items-start justify-between gap-3">
	<div class="min-w-0">
		<h1 class="text-[1.75rem] leading-tight font-semibold break-words text-gray-900">
			{account.name}
		</h1>
		<p class="mt-1 text-sm break-words text-gray-500">{account.email}</p>
	</div>
	<div class="flex items-center gap-2">
		{#if account.suspendedAt}
			<Badge label="Suspended" variant="red" />
			<form
				method="POST"
				action="?/reinstate"
				use:confirmSubmit={{
					title: 'Reinstate account',
					message: 'This account will be able to sign in again, and its share links will resolve.',
					confirmLabel: 'Reinstate'
				}}
				use:enhanceFeedback={{ successMessage: 'Account reinstated.' }}
			>
				<button type="submit" class="btn-primary btn-lg">Reinstate</button>
			</form>
		{:else}
			<Badge label="Active" variant="green" />
			<button type="button" class="btn-danger btn-lg" onclick={() => (showSuspend = true)}>
				Suspend
			</button>
		{/if}
	</div>
</div>

{#if form?.message}
	<p
		class="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
		role="alert"
	>
		{form.message}
	</p>
{/if}

<div class="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
	<StatCard label="Tracked value" value={formatMoney(stats.trackedValueCents)} />
	<StatCard label="Collected" value={formatMoney(stats.collectedCents)} tone="positive" />
	<StatCard
		label="Outstanding"
		value={formatMoney(stats.outstandingCents)}
		tone={stats.outstandingCents > 0 ? 'warning' : 'neutral'}
	/>
	<StatCard label="Storage" value={formatBytes(stats.storageBytes)} hint={`${stats.files} files`} />
</div>

<div class="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-2">
	<SectionCard title="Account" description="How this account signs in.">
		<dl class="divide-y divide-gray-100">
			<div class="flex items-baseline justify-between gap-4 px-4 py-3 md:px-5">
				<dt class="text-sm text-gray-500">Sign-in</dt>
				<dd class="text-sm text-gray-900">{providers}</dd>
			</div>
			<div class="flex items-baseline justify-between gap-4 px-4 py-3 md:px-5">
				<dt class="text-sm text-gray-500">Signed up</dt>
				<dd class="num text-sm text-gray-900">
					{formatDateTime(account.createdAt, data.timeZone)}
				</dd>
			</div>
			<div class="flex items-baseline justify-between gap-4 px-4 py-3 md:px-5">
				<dt class="text-sm text-gray-500">Last activity</dt>
				<dd class="num text-sm text-gray-900">
					{stats.lastActivityAt ? formatDateTime(stats.lastActivityAt, data.timeZone) : 'None'}
				</dd>
			</div>
			{#if account.suspendedAt}
				<div class="flex items-baseline justify-between gap-4 px-4 py-3 md:px-5">
					<dt class="text-sm text-gray-500">Suspended</dt>
					<dd class="num text-sm text-red-700">
						{formatDateTime(account.suspendedAt, data.timeZone)}
					</dd>
				</div>
			{/if}
		</dl>
	</SectionCard>

	<SectionCard title="Contents" description="Counts only — no client or project detail.">
		<dl class="divide-y divide-gray-100">
			<div class="flex items-baseline justify-between gap-4 px-4 py-3 md:px-5">
				<dt class="text-sm text-gray-500">Clients</dt>
				<dd class="num text-sm text-gray-900">{stats.clients}</dd>
			</div>
			<div class="flex items-baseline justify-between gap-4 px-4 py-3 md:px-5">
				<dt class="text-sm text-gray-500">Projects</dt>
				<dd class="num text-sm text-gray-900">
					{stats.projects}
					<span class="text-gray-500">({stats.activeProjects} active)</span>
				</dd>
			</div>
			<div class="flex items-baseline justify-between gap-4 px-4 py-3 md:px-5">
				<dt class="text-sm text-gray-500">Payments recorded</dt>
				<dd class="num text-sm text-gray-900">{stats.payments}</dd>
			</div>
			<div class="flex items-baseline justify-between gap-4 px-4 py-3 md:px-5">
				<dt class="text-sm text-gray-500">Files</dt>
				<dd class="num text-sm text-gray-900">{stats.files}</dd>
			</div>
		</dl>
	</SectionCard>
</div>

<div class="mt-5">
	<SectionCard title="Danger zone" description="Deletion cannot be undone.">
		<div class="flex flex-wrap items-center justify-between gap-3 px-4 py-4 md:px-5">
			<div class="min-w-0">
				<p class="text-sm font-medium text-gray-900">Delete this account</p>
				<p class="mt-0.5 text-sm text-gray-500">
					Removes the account and every client, project, payment and file it owns. There is no undo.
				</p>
			</div>
			<button type="button" class="btn-danger shrink-0" onclick={() => (showDelete = true)}>
				Delete account
			</button>
		</div>
	</SectionCard>
</div>

<Modal
	bind:open={showSuspend}
	title="Suspend account"
	description="The account will be signed out immediately, will not be able to sign back in, and its public share links will stop resolving. Reversible."
	size="sm"
>
	<form
		method="POST"
		action="?/suspend"
		use:enhanceFeedback={{
			successMessage: 'Account suspended.',
			onSuccess: () => {
				showSuspend = false;
				typedEmail = '';
			}
		}}
		class="space-y-4"
	>
		<div>
			<label for="confirm-email" class="mb-1 block text-sm font-medium text-gray-700">
				Type <span class="num font-semibold text-gray-900">{account.email}</span> to confirm
			</label>
			<input
				id="confirm-email"
				name="email"
				type="text"
				autocomplete="off"
				bind:value={typedEmail}
				class="field"
			/>
		</div>
		<div class="flex justify-end gap-2">
			<button type="button" class="btn-quiet" onclick={() => (showSuspend = false)}>Cancel</button>
			<button type="submit" class="btn-danger" disabled={!emailMatches}>Suspend account</button>
		</div>
	</form>
</Modal>

<Modal
	bind:open={showDelete}
	title="Delete account"
	description="This permanently removes the account and everything it owns — clients, projects, payments and files. It cannot be undone."
	size="sm"
>
	<form
		method="POST"
		action="?/delete"
		use:enhanceFeedback={{
			onSuccess: () => {
				showDelete = false;
				deleteTypedEmail = '';
			}
		}}
		class="space-y-4"
	>
		<div>
			<label for="confirm-delete-email" class="mb-1 block text-sm font-medium text-gray-700">
				Type <span class="num font-semibold text-gray-900">{account.email}</span> to confirm
			</label>
			<input
				id="confirm-delete-email"
				name="email"
				type="text"
				autocomplete="off"
				bind:value={deleteTypedEmail}
				class="field"
			/>
		</div>
		<div class="flex justify-end gap-2">
			<button type="button" class="btn-quiet" onclick={() => (showDelete = false)}>Cancel</button>
			<button type="submit" class="btn-danger" disabled={!deleteMatches}>
				Permanently delete
			</button>
		</div>
	</form>
</Modal>
