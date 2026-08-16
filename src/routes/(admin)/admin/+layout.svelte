<script lang="ts">
	import { APP_NAME } from '$lib/app';
	import { page } from '$app/state';
	import Toast from '$lib/components/Toast.svelte';
	import Confirm from '$lib/components/Confirm.svelte';
	import { toast } from '$lib/stores/toast';

	let { children, data } = $props();

	// A deleted account redirects here with a flash; surface it as a toast, the
	// same way the main app shell does.
	$effect(() => {
		if (data.flash) toast(data.flash, 'success');
	});

	const nav = [
		{ href: '/admin', label: 'Overview' },
		{ href: '/admin/accounts', label: 'Accounts' },
		{ href: '/admin/settings', label: 'Settings' }
	];

	function isActive(href: string): boolean {
		// `/admin` would otherwise match every child route.
		if (href === '/admin') return page.url.pathname === '/admin';
		return page.url.pathname === href || page.url.pathname.startsWith(href + '/');
	}
</script>

<svelte:head><title>Operator · {APP_NAME}</title></svelte:head>

<div class="min-h-screen bg-gray-50">
	<a
		href="#main-content"
		class="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:border focus:border-gray-300 focus:bg-white focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-gray-900"
	>
		Skip to content
	</a>

	<!--
		Ink-dark chrome rather than the app's paper white. The console reaches
		across every account, so it should never be mistaken for the ordinary
		signed-in app at a glance.
	-->
	<header class="bg-gray-900 text-gray-100">
		<div class="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-3 md:px-8">
			<div class="flex min-w-0 items-center gap-2.5">
				<span
					class="num flex h-6 w-6 shrink-0 items-center justify-center rounded bg-gray-100 text-xs font-semibold text-gray-900"
					aria-hidden="true"
				>
					₱
				</span>
				<span class="truncate text-sm font-semibold tracking-tight">{APP_NAME} operator</span>
			</div>
			<div class="flex shrink-0 items-center gap-4">
				<!-- Which operator is looking belongs in the chrome, not on every page. -->
				<span class="hidden text-[0.8125rem] text-gray-400 sm:inline">{data.user.email}</span>
				<a
					href="/dashboard"
					class="-my-1.5 py-1.5 text-[0.8125rem] font-medium text-gray-300 hover:text-white"
				>
					Back to app
				</a>
			</div>
		</div>

		<nav
			class="relative mx-auto scrollbar-hidden flex w-full max-w-6xl gap-1 overflow-x-auto px-4 md:px-8"
			aria-label="Operator"
		>
			{#each nav as item}
				{@const active = isActive(item.href)}
				<a
					href={item.href}
					aria-current={active ? 'page' : undefined}
					class={`flex min-h-10 items-center border-b-2 px-3 text-[0.8125rem] font-medium whitespace-nowrap ${
						active
							? 'border-white text-white'
							: 'border-transparent text-gray-400 hover:text-gray-100'
					}`}
				>
					{item.label}
				</a>
			{/each}
		</nav>
	</header>

	<main id="main-content" tabindex="-1" class="mx-auto w-full max-w-6xl px-4 py-6 md:px-8 md:py-9">
		{@render children()}
	</main>
</div>

<Toast />
<Confirm />
