<script lang="ts">
	import { page } from '$app/state';

	/*
	 * The one page in the app that both the account owner and their clients can
	 * land on, so it assumes nothing: no sidebar, no session, no jargon. It says
	 * what happened in plain words, says whether anything was changed, and gives
	 * one obvious way onward. Never a stack trace, never a bare status code.
	 */

	type Notice = {
		eyebrow: string;
		title: string;
		body: string;
		hint?: string;
		/** `lead` introduces the link when the reader may not be the account owner. */
		action?: { href: string; label: string; quiet?: boolean; lead?: string };
	};

	const dashboard = { href: '/dashboard', label: 'Go to the dashboard' };

	// Public share links live under /p/<token>; a client, not the owner, is reading.
	const isShareLink = $derived(page.url.pathname.startsWith('/p/'));

	const notice: Notice = $derived.by(() => {
		const status = page.status;

		if (status === 404 && isShareLink) {
			return {
				eyebrow: 'Link unavailable',
				title: 'This project link is no longer active',
				body: 'The person who sent it may have turned sharing off, or replaced it with a fresh link. Nothing has gone missing — only the link has changed.',
				hint: 'Ask whoever sent it for the current link, and it will open again.',
				action: {
					href: '/dashboard',
					label: 'Go to your dashboard',
					quiet: true,
					lead: 'Sent this link yourself?'
				}
			};
		}

		if (status === 404) {
			return {
				eyebrow: 'Page not found',
				title: "We couldn't find that page",
				body: 'It may have been deleted, or the address may be slightly off. Nothing has been changed.',
				action: dashboard
			};
		}

		if (status === 401) {
			return {
				eyebrow: 'Signed out',
				title: 'Please sign in to continue',
				body: 'Your session has ended. Signing in again will bring you straight back to your records.',
				action: { href: '/login', label: 'Sign in' }
			};
		}

		if (status === 403) {
			return {
				eyebrow: 'No access',
				title: 'This page is not available to you',
				body: 'It belongs to a different account. If you expected to see it, sign in with the account that owns the record.',
				action: dashboard
			};
		}

		if (status >= 500) {
			return {
				eyebrow: 'Something went wrong',
				title: "We couldn't complete that request",
				body: 'The problem is on our side, not yours. Nothing was recorded, so it is safe to try again in a moment.',
				hint: 'If it keeps happening, wait a minute before trying once more.',
				action: dashboard
			};
		}

		return {
			eyebrow: 'Request stopped',
			title: "We couldn't open that page",
			body: 'The page did not load. Please try again in a moment.',
			action: dashboard
		};
	});

	/*
	 * Server-thrown messages are written for people ("This project link is no
	 * longer available."), so they are worth showing — but framework defaults
	 * and anything from a 5xx are noise at best and internals at worst.
	 */
	const detail = $derived.by(() => {
		if (page.status >= 500) return '';
		// The share-link copy above already says everything the thrown message says.
		if (isShareLink) return '';
		const message = page.error?.message?.trim() ?? '';
		if (!message) return '';
		const generic = ['internal error', 'not found', 'forbidden', 'unauthorized', 'bad request'];
		return generic.includes(message.toLowerCase()) ? '' : message;
	});
</script>

<svelte:head>
	<title>{notice.title}</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<div class="flex min-h-screen items-center justify-center bg-gray-50 px-4 py-12">
	<div class="w-full max-w-md">
		<div class="card px-5 py-6 sm:px-7 sm:py-8">
			<div class="flex items-baseline justify-between gap-4">
				<p class="eyebrow">{notice.eyebrow}</p>
				<span class="num text-xs text-gray-400">{page.status}</span>
			</div>

			<h1 class="mt-3 text-xl leading-tight font-semibold text-gray-900">{notice.title}</h1>
			<p class="mt-2.5 text-sm leading-relaxed text-gray-600">{notice.body}</p>

			{#if detail}
				<p class="rule-total mt-5 pt-4 text-sm text-gray-700">{detail}</p>
			{/if}

			{#if notice.hint}
				<p class="mt-4 border-l-2 border-gray-200 pl-3 text-sm leading-relaxed text-gray-500">
					{notice.hint}
				</p>
			{/if}

			{#if notice.action}
				<div class="mt-6">
					{#if notice.action.lead}
						<p class="mb-2 text-xs text-gray-500">{notice.action.lead}</p>
					{/if}
					<a
						href={notice.action.href}
						class={notice.action.quiet ? 'btn-quiet' : 'btn-primary btn-lg'}
					>
						{notice.action.label}
					</a>
				</div>
			{/if}
		</div>
	</div>
</div>
