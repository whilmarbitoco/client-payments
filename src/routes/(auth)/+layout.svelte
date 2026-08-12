<script lang="ts">
	import { APP_NAME } from '$lib/app';
	let { children } = $props();
</script>

<div class="flex min-h-screen flex-col justify-center bg-gray-50 px-4 py-12">
	<div class="mx-auto w-full max-w-sm">
		<div class="flex items-center gap-2.5">
			<span
				class="num flex h-8 w-8 items-center justify-center rounded bg-blue-600 text-base font-semibold text-white"
				aria-hidden="true"
			>
				₱
			</span>
			<span class="text-[0.9375rem] font-semibold tracking-tight text-gray-900">
				{APP_NAME}
			</span>
		</div>

		<div class="mt-6 rounded-lg border border-gray-200 bg-white p-7">
			{@render children()}
		</div>

		<p class="mt-6 text-xs leading-relaxed text-gray-500">
			Track what was agreed, what was paid, what remains, and what was delivered — for every client
			and every project.
		</p>
	</div>
</div>
