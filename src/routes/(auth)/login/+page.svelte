<script lang="ts">
	import { authClient } from '$lib/auth-client';
	import { page } from '$app/state';
	import { titleFor } from '$lib/app';
	import { enhanceFeedback } from '$lib/utils/enhance';
	let googleSigningIn = $state(false);
	let { form, data } = $props();

	// Set by the request chokepoint when it turns a suspended account away.
	const suspended = $derived(page.url.searchParams.get('suspended') === '1');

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

<svelte:head><title>{titleFor('Sign in')}</title></svelte:head>

<h1 class="text-lg font-semibold text-gray-900">Sign in</h1>
<p class="mt-1 text-sm text-gray-500">Welcome back.</p>

{#if suspended}
	<p
		class="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
		role="alert"
	>
		This account has been suspended.
	</p>
{/if}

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

<form method="POST" action="?/signInEmail" use:enhanceFeedback class="mt-6 space-y-4">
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
			autocomplete="current-password"
			required
			class="field"
		/>
	</div>
	<button type="submit" class="btn-primary btn-lg w-full">Sign in</button>
</form>

{#if data.signupsEnabled}
	<p class="mt-6 text-sm text-gray-500">
		No account yet?
		<a href="/signup" class="tap font-medium text-blue-700 hover:text-blue-800">Create one</a>
	</p>
{/if}
