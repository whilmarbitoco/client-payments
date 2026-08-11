<script lang="ts">
	import { untrack } from 'svelte';
	import { navigating } from '$app/state';

	/*
	 * A hairline of ledger green along the top edge, shown while a server-rendered
	 * navigation is in flight. It is deliberately quiet: it waits out fast loads
	 * so it never flashes, it creeps rather than jumps so the movement reads as
	 * progress, and it is decoration only — screen readers ignore it, and the
	 * global reduced-motion rule collapses its transitions to nothing.
	 */

	/** Navigations quicker than this never show a bar at all. */
	const APPEAR_AFTER_MS = 150;
	/** How long the completed bar lingers while it fades. */
	const FADE_OUT_MS = 400;

	let phase = $state<'idle' | 'loading' | 'done'>('idle');

	$effect(() => {
		// `navigating.to` is null between navigations, and an object during one.
		const isNavigating = navigating.to !== null;
		let appear: ReturnType<typeof setTimeout>;
		let settle: ReturnType<typeof setTimeout>;

		if (isNavigating) {
			// A second navigation on the heels of the first restarts from zero.
			if (untrack(() => phase) === 'done') phase = 'idle';
			appear = setTimeout(() => (phase = 'loading'), APPEAR_AFTER_MS);
		} else if (untrack(() => phase) === 'loading') {
			// Only run the finish out if the bar actually made it on screen.
			phase = 'done';
			settle = setTimeout(() => (phase = 'idle'), FADE_OUT_MS);
		} else {
			phase = 'idle';
		}

		return () => {
			clearTimeout(appear);
			clearTimeout(settle);
		};
	});
</script>

<div
	class="nav-progress"
	class:is-loading={phase === 'loading'}
	class:is-done={phase === 'done'}
	aria-hidden="true"
>
	<div class="nav-progress-bar bg-blue-600"></div>
</div>

<style>
	.nav-progress {
		position: fixed;
		inset-inline: 0;
		top: 0;
		z-index: 50;
		height: 2px;
		pointer-events: none;
	}

	.nav-progress-bar {
		height: 100%;
		width: 100%;
		opacity: 0;
		transform: scaleX(0);
		transform-origin: left center;
		transition:
			opacity 200ms ease,
			transform 200ms ease;
	}

	/*
	 * The real duration is unknowable, so the bar eases towards — but never
	 * reaches — the far edge, decelerating as it goes.
	 */
	.is-loading .nav-progress-bar {
		opacity: 1;
		transform: scaleX(0.9);
		transition:
			opacity 120ms ease,
			transform 8s cubic-bezier(0, 0.6, 0.1, 1);
	}

	.is-done .nav-progress-bar {
		opacity: 0;
		transform: scaleX(1);
		transition:
			transform 140ms ease-out,
			opacity 260ms ease 120ms;
	}
</style>
