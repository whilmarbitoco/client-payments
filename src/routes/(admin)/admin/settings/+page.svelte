<script lang="ts">
	import Badge from '$lib/components/Badge.svelte';
	import SectionCard from '$lib/components/SectionCard.svelte';
	import { confirmSubmit } from '$lib/utils/confirm-action';
	import { enhanceFeedback } from '$lib/utils/enhance';
	import { formatDateTime } from '$lib/utils/dates';

	let { data } = $props();
	const open = $derived(data.settings.signupsEnabled);
</script>

<div>
	<h1 class="text-[1.75rem] leading-tight font-semibold text-gray-900">Settings</h1>
	<p class="mt-1 text-sm text-gray-500">Instance-wide, not tied to any account.</p>
</div>

<div class="mt-6 max-w-2xl">
	<SectionCard title="Sign-ups" description="Whether anyone new can create an account here.">
		{#snippet actions()}
			<Badge label={open ? 'Open' : 'Closed'} variant={open ? 'green' : 'red'} />
		{/snippet}

		<div class="px-4 py-4 md:px-5">
			<p class="text-sm text-gray-600">
				{#if open}
					Anyone who reaches this deployment can create an account, by email or with Google.
				{:else}
					No new account can be created — the sign-up form is closed and a Google sign-in from an
					unknown address is refused. People who already have an account are unaffected.
				{/if}
			</p>

			{#if data.settings.updatedAt}
				<p class="mt-2 text-xs text-gray-500">
					{open ? 'Opened' : 'Closed'}
					{#if data.settings.updatedByEmail}by {data.settings.updatedByEmail}{/if}
					on {formatDateTime(data.settings.updatedAt, data.timeZone)}
				</p>
			{/if}

			<form
				method="POST"
				action="?/signups"
				use:confirmSubmit={{
					title: open ? 'Close sign-ups' : 'Open sign-ups',
					message: open
						? 'Nobody new will be able to create an account, by email or with Google. Existing accounts are unaffected.'
						: 'Anyone who reaches this deployment will be able to create an account.',
					confirmLabel: open ? 'Close sign-ups' : 'Open sign-ups',
					danger: open
				}}
				use:enhanceFeedback={{
					successMessage: open ? 'Sign-ups closed.' : 'Sign-ups opened.'
				}}
				class="mt-4"
			>
				<input type="hidden" name="enabled" value={open ? 'false' : 'true'} />
				<button type="submit" class={open ? 'btn-danger' : 'btn-primary'}>
					{open ? 'Close sign-ups' : 'Open sign-ups'}
				</button>
			</form>
		</div>
	</SectionCard>
</div>
