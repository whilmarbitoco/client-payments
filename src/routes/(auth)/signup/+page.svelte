<script lang="ts">
	import { titleFor } from '$lib/app';
	import { enhanceFeedback } from '$lib/utils/enhance';
	let { form } = $props();
</script>

<svelte:head><title>{titleFor('Create account')}</title></svelte:head>

<h1 class="text-lg font-semibold text-gray-900">Create account</h1>
<p class="mt-1 text-sm text-gray-500">Start tracking clients, projects, and payments.</p>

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
	<a href="/login" class="font-medium text-blue-700 hover:text-blue-800">Sign in</a>
</p>
