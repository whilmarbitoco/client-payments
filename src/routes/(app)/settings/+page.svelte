<script lang="ts">
	import { titleFor } from '$lib/app';
	import SectionCard from '$lib/components/SectionCard.svelte';

	let { data } = $props();
</script>

<svelte:head><title>{titleFor('Settings')}</title></svelte:head>

<h1 class="text-[1.75rem] leading-tight font-semibold text-gray-900">Settings</h1>
<p class="mt-1 text-sm text-gray-500">Your account and how this workspace is configured.</p>

<div class="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
	<SectionCard title="Account">
		<dl class="divide-y divide-gray-200 text-sm">
			<div class="flex justify-between gap-4 px-4 py-3">
				<dt class="text-gray-600">Name</dt>
				<dd class="font-medium text-gray-900">{data.account.name}</dd>
			</div>
			<div class="flex justify-between gap-4 px-4 py-3">
				<dt class="text-gray-600">Email</dt>
				<dd class="font-medium text-gray-900">{data.account.email}</dd>
			</div>
		</dl>
		<div class="border-t border-gray-200 p-4">
			<form method="POST" action="/signout">
				<button type="submit" class="btn-quiet btn-lg"> Sign out </button>
			</form>
		</div>
	</SectionCard>

	<SectionCard title="Application" description="Configured through environment variables.">
		<dl class="divide-y divide-gray-200 text-sm">
			<div class="flex justify-between gap-4 px-4 py-3">
				<dt class="text-gray-600">Timezone</dt>
				<dd class="font-medium text-gray-900">{data.app.timeZone}</dd>
			</div>
			<div class="flex justify-between gap-4 px-4 py-3">
				<dt class="text-gray-600">Currency</dt>
				<dd class="font-medium text-gray-900">{data.app.currency}</dd>
			</div>
			<div class="flex justify-between gap-4 px-4 py-3">
				<dt class="text-gray-600">Public link origin</dt>
				<dd class="truncate font-medium text-gray-900">{data.app.publicOrigin}</dd>
			</div>
		</dl>
		<p class="border-t border-gray-200 px-4 py-3 text-xs text-gray-500">
			Delivery and payment due dates are calculated in the application timezone, never from the
			browser clock.
		</p>
	</SectionCard>
</div>
