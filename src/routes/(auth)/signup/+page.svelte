<script lang="ts">
	import { authClient } from '$lib/auth-client';
	import { titleFor } from '$lib/app';

	let googleSigningIn = $state(false);
	let { data } = $props();

	async function signInWithGoogle() {
		googleSigningIn = true;
		try {
			await authClient.signIn.social({
				provider: 'google',
				callbackURL: '/dashboard'
			});
		} finally {
			googleSigningIn = false;
		}
	}
</script>

<svelte:head><title>{titleFor('Create account')}</title></svelte:head>

{#if !data.signupsEnabled}
	<h1 class="text-lg font-semibold text-gray-900">Sign-ups are closed</h1>
	<p class="mt-1 text-sm text-gray-500">
		This instance is not accepting new accounts right now. If you were expecting an invitation, ask
		whoever runs it.
	</p>
{:else}
	<h1 class="text-lg font-semibold text-gray-900">Create account</h1>
	<p class="mt-1 text-sm text-gray-500">Start tracking clients, projects, and payments.</p>

	<button
		type="button"
		class="btn-quiet btn-lg mt-6 w-full"
		disabled={googleSigningIn}
		onclick={signInWithGoogle}
	>
		{googleSigningIn ? 'Redirecting to Google...' : 'Continue with Google'}
	</button>

	<p class="mt-4 text-xs text-gray-500">
		Accounts are created with Google, which is also how you will sign in.
	</p>
{/if}

<p class="mt-6 text-sm text-gray-500">
	Already have an account?
	<a href="/login" class="tap font-medium text-blue-700 hover:text-blue-800">Sign in</a>
</p>
