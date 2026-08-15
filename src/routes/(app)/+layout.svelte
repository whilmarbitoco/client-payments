<script lang="ts">
	import { APP_NAME } from '$lib/app';
	import { page } from '$app/state';
	import Toast from '$lib/components/Toast.svelte';
	import Confirm from '$lib/components/Confirm.svelte';
	import { toast } from '$lib/stores/toast';

	let { children, data } = $props();

	$effect(() => {
		if (data.flash) toast(data.flash, 'success');
	});

	// 16px stroke icons, drawn inline so the shell has no icon dependency.
	const icons: Record<string, string> = {
		dashboard: 'M3 3h6v7H3zM3 12h6v3H3zM11 3h6v4h-6zM11 9h6v6h-6z',
		clients:
			'M7 8a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM2.5 16v-1a4 4 0 014-4h1a4 4 0 014 4v1M14 8.5a2 2 0 100-4M17.5 16v-1a3.5 3.5 0 00-2.5-3.35',
		projects:
			'M2.5 5.5a1 1 0 011-1h3.2a1 1 0 01.8.4l.9 1.2h6.3a1 1 0 011 1v7.4a1 1 0 01-1 1h-11.2a1 1 0 01-1-1z',
		payments: 'M2.5 5.5h15v9h-15zM6 9h4.5a1.75 1.75 0 010 3.5H6M6 10.75h5M7.5 7.5v6.5',
		settings: 'M4 5h12M4 10h12M4 15h12M7.5 3.5v3M13 8.5v3M9 13.5v3',
		admin: 'M10 2.5l6 2.5v4.5c0 3.4-2.4 6.2-6 7.5-3.6-1.3-6-4.1-6-7.5V5z'
	};

	// The operator link is the only nav entry that is not for everyone. It is a
	// convenience, not the guard: /admin refuses on its own.
	const nav = $derived([
		{ href: '/dashboard', label: 'Dashboard', icon: 'dashboard' },
		{ href: '/clients', label: 'Clients', icon: 'clients' },
		{ href: '/projects', label: 'Projects', icon: 'projects' },
		{ href: '/payments', label: 'Payments', icon: 'payments' },
		{ href: '/settings', label: 'Settings', icon: 'settings' },
		...(data.isAdmin ? [{ href: '/admin', label: 'Admin', icon: 'admin' }] : [])
	]);

	function isActive(href: string): boolean {
		return page.url.pathname === href || page.url.pathname.startsWith(href + '/');
	}
</script>

<svelte:head><title>{APP_NAME}</title></svelte:head>

{#snippet icon(path: string)}
	<svg
		viewBox="0 0 20 20"
		fill="none"
		stroke="currentColor"
		stroke-width="1.5"
		stroke-linecap="round"
		stroke-linejoin="round"
		class="h-4 w-4 shrink-0"
		aria-hidden="true"
	>
		<path d={path} />
	</svg>
{/snippet}

<div class="min-h-screen bg-gray-50">
	<!-- Invisible until tabbed to: lets keyboard users skip the whole nav rail. -->
	<a
		href="#main-content"
		class="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:border focus:border-gray-300 focus:bg-white focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-gray-900"
	>
		Skip to content
	</a>

	<!-- Desktop: the sidebar carries navigation and identity, so no top chrome. -->
	<aside
		class="fixed inset-y-0 left-0 z-20 hidden w-60 flex-col border-r border-gray-200 bg-white md:flex"
	>
		<div class="flex h-16 items-center gap-2.5 px-5">
			<a href="/dashboard" class="flex items-center gap-2.5">
				<span
					class="num flex h-7 w-7 items-center justify-center rounded bg-blue-600 text-sm font-semibold text-white"
					aria-hidden="true"
				>
					₱
				</span>
				<span class="text-sm font-semibold tracking-tight text-gray-900">{APP_NAME}</span>
			</a>
		</div>

		<nav class="flex-1 px-3 py-2" aria-label="Main">
			<ul class="space-y-0.5">
				{#each nav as item}
					{@const active = isActive(item.href)}
					<li class="relative">
						{#if active}
							<span
								class="absolute inset-y-1 left-0 w-0.5 rounded-full bg-blue-600"
								aria-hidden="true"
							></span>
						{/if}
						<a
							href={item.href}
							aria-current={active ? 'page' : undefined}
							class={`flex items-center gap-2.5 rounded-md px-3 py-2 text-[0.8125rem] font-medium transition-colors ${
								active
									? 'bg-blue-50 text-blue-800'
									: 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
							}`}
						>
							{@render icon(icons[item.icon])}
							{item.label}
						</a>
					</li>
				{/each}
			</ul>
		</nav>

		<div class="border-t border-gray-200 p-3">
			<div class="px-2 py-1.5">
				<p class="truncate text-[0.8125rem] font-medium text-gray-900">{data.user?.name}</p>
				<p class="truncate text-xs text-gray-500">{data.user?.email}</p>
			</div>
			<form method="POST" action="/signout" class="mt-1">
				<button
					type="submit"
					class="w-full rounded-md px-2 py-1.5 text-left text-[0.8125rem] font-medium text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900"
				>
					Sign out
				</button>
			</form>
		</div>
	</aside>

	<div class="md:pl-60">
		<!-- Mobile: brand bar with a scrollable nav rail. -->
		<header class="sticky top-0 z-10 border-b border-gray-200 bg-white/95 backdrop-blur md:hidden">
			<div class="flex h-14 items-center justify-between px-4">
				<a href="/dashboard" class="-mx-2 flex min-h-10 items-center gap-2 px-2">
					<span
						class="num flex h-6 w-6 items-center justify-center rounded bg-blue-600 text-xs font-semibold text-white"
						aria-hidden="true"
					>
						₱
					</span>
					<span class="text-sm font-semibold tracking-tight text-gray-900">{APP_NAME}</span>
				</a>
				<form method="POST" action="/signout">
					<button
						type="submit"
						class="-mr-2 rounded-md px-2 py-2.5 text-xs font-medium text-gray-500 hover:text-gray-900"
					>
						Sign out
					</button>
				</form>
			</div>
			<nav class="relative scrollbar-hidden flex gap-1 overflow-x-auto px-3 pb-2" aria-label="Main">
				{#each nav as item}
					{@const active = isActive(item.href)}
					<a
						href={item.href}
						aria-current={active ? 'page' : undefined}
						class={`flex min-h-10 items-center rounded-md px-3 text-[0.8125rem] font-medium whitespace-nowrap ${
							active ? 'bg-blue-50 text-blue-800' : 'text-gray-600 hover:bg-gray-100'
						}`}
					>
						{item.label}
					</a>
				{/each}
			</nav>
		</header>

		<main
			id="main-content"
			tabindex="-1"
			class="mx-auto w-full max-w-6xl px-4 py-6 md:px-8 md:py-9"
		>
			{@render children()}
		</main>
	</div>
</div>

<Toast />
<Confirm />
