<script lang="ts">
	import { authClient } from '$lib/auth-client';
	import { titleFor } from '$lib/app';
	import { enhanceFeedback } from '$lib/utils/enhance';

	let googleSigningIn = $state(false);
	let { form, data } = $props();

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

	<p class="mt-6 text-sm text-gray-500">
		Already have an account?
		<a href="/login" class="tap font-medium text-blue-700 hover:text-blue-800">Sign in</a>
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

	<div class="my-6 flex items-center gap-3">
		<div class="h-px flex-1 bg-gray-200"></div>
		<span class="text-xs font-medium tracking-wide text-gray-400 uppercase">or</span>
		<div class="h-px flex-1 bg-gray-200"></div>
	</div>

	{#if form?.message}
		<p
			class="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
			role="alert"
		>
			{form.message}
		</p>
	{/if}

	<form method="POST" action="?/signUpEmail" use:enhanceFeedback class="mt-6 space-y-4">
		<div>
			<label for="name" class="mb-1 block text-sm font-medium text-gray-700">Name</label>
			<input id="name" name="name" type="text" autocomplete="name" required class="field" />
		</div>
		<div>
			<label for="email" class="mb-1 block text-sm font-medium text-gray-700">Email</label>
			<input id="email" name="email" type="email" autocomplete="email" required class="field" />
		</div>
		<div>
			<label for="password" class="mb-1 block text-sm font-medium text-gray-700">Password</label>
			<input
				id="password"
				name="password"
				type="password"
				autocomplete="new-password"
				minlength="8"
				required
				aria-describedby="password-hint"
				class="field"
			/>
			<p id="password-hint" class="mt-1 text-xs text-gray-500">At least 8 characters</p>
		</div>
		<button type="submit" class="btn-primary btn-lg w-full"> Create account </button>
	</form>

	<p class="mt-6 text-sm text-gray-500">
		Already have an account?
		<a href="/login" class="tap font-medium text-blue-700 hover:text-blue-800">Sign in</a>
	</p>
{/if}
