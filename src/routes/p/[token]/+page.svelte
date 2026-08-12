<script lang="ts">
	import Badge from '$lib/components/Badge.svelte';
	import FinancialSummary from '$lib/components/FinancialSummary.svelte';
	import ProgressBar from '$lib/components/ProgressBar.svelte';
	import { formatDate, formatDateTime } from '$lib/utils/dates';
	import { formatMoney } from '$lib/utils/money';
	import {
		deliveryStatusMeta,
		milestoneStatusMeta,
		paymentMethodLabel,
		paymentTypeLabel,
		projectStatusMeta
	} from '$lib/utils/labels';

	let { data } = $props();

	const project = $derived(data.project);
	const status = $derived(projectStatusMeta(project.status));
	const delivery = $derived(deliveryStatusMeta(project.delivery.status));

	const milestoneMark = (state: string) =>
		state === 'COMPLETED' ? '✓' : state === 'IN_PROGRESS' ? '●' : state === 'SKIPPED' ? '–' : '○';
</script>

<svelte:head>
	<title>{project.name}</title>
	<meta name="robots" content="noindex, nofollow" />
	<meta name="description" content="Project status and payment summary." />
</svelte:head>

<!--
	The client-facing artifact: a single statement column that reads top to
	bottom — what the project is, what it costs, what has been paid, where it
	stands — and prints cleanly if the client wants a paper copy.
-->
<div class="min-h-screen bg-gray-50 py-8 sm:py-14 print:bg-white print:py-0">
	<div class="mx-auto w-full max-w-2xl px-4 sm:px-6 print:max-w-none print:px-0">
		<header class="rounded-t-lg border border-gray-200 bg-white px-5 py-6 sm:px-8 sm:py-8">
			<div class="flex items-start justify-between gap-4">
				<div class="min-w-0">
					<p class="eyebrow">Project statement</p>
					<h1 class="mt-2 text-2xl leading-tight font-semibold text-gray-900 sm:text-[1.75rem]">
						{project.name}
					</h1>
					{#if project.clientName}
						<p class="mt-1.5 text-sm text-gray-600">Prepared for {project.clientName}</p>
					{/if}
				</div>
				<span
					class="num hidden h-10 w-10 shrink-0 items-center justify-center rounded bg-blue-600 text-lg font-semibold text-white sm:flex"
					aria-hidden="true"
				>
					₱
				</span>
			</div>

			{#if project.description}
				<p class="mt-4 text-sm leading-relaxed text-gray-700">{project.description}</p>
			{/if}

			<div class="mt-5 flex flex-wrap items-center gap-2">
				<Badge label={status.label} variant={status.variant} />
				<Badge label={delivery.label} variant={delivery.variant} />
			</div>
		</header>

		<section class="border-x border-gray-200 bg-white">
			<h2 class="eyebrow border-b border-gray-200 px-5 py-2.5 sm:px-8">Project cost</h2>
			<div class="sm:px-3">
				<FinancialSummary financials={project.financials} />
			</div>
		</section>

		<section class="border-x border-t border-gray-200 bg-white px-5 py-5 sm:px-8">
			<div class="grid grid-cols-1 gap-5 sm:grid-cols-2">
				<ProgressBar
					percent={project.progress}
					label="Progress"
					hint={project.progress === null ? 'Milestones are not set up yet.' : ''}
				/>
				<dl class="space-y-2 text-sm">
					<div class="flex items-baseline justify-between gap-4">
						<dt class="text-gray-600">Agreed delivery</dt>
						<dd class="num text-gray-900">{formatDate(project.deliveryDate)}</dd>
					</div>
					<div class="flex items-baseline justify-between gap-4">
						<dt class="text-gray-600">Delivery status</dt>
						<dd class="text-gray-900">{delivery.label}</dd>
					</div>
				</dl>
			</div>
		</section>

		{#if project.milestones.length > 0}
			<section class="border-x border-t border-gray-200 bg-white">
				<h2 class="eyebrow border-b border-gray-200 px-5 py-2.5 sm:px-8">Milestones</h2>
				<ul class="divide-y divide-gray-100">
					{#each project.milestones as milestone}
						{@const meta = milestoneStatusMeta(milestone.status)}
						<li class="flex items-start justify-between gap-3 px-5 py-3 sm:px-8">
							<div class="flex min-w-0 items-start gap-3">
								<span
									class={`mt-0.5 w-3.5 shrink-0 text-center text-sm ${
										milestone.status === 'COMPLETED' ? 'text-green-600' : 'text-gray-400'
									}`}
									aria-hidden="true"
								>
									{milestoneMark(milestone.status)}
								</span>
								<div class="min-w-0">
									<p class="text-sm font-medium text-gray-900">{milestone.name}</p>
									<p class="mt-0.5 text-xs text-gray-500">
										{#if milestone.completedAt}
											Completed
											<span class="num">{formatDateTime(milestone.completedAt, data.timeZone)}</span
											>
										{:else if milestone.dueDate}
											Due <span class="num">{formatDate(milestone.dueDate)}</span>
										{:else}
											Not scheduled
										{/if}
									</p>
								</div>
							</div>
							<Badge label={meta.label} variant={meta.variant} size="sm" />
						</li>
					{/each}
				</ul>
			</section>
		{/if}

		{#if project.payments.length > 0}
			<section class="border-x border-t border-gray-200 bg-white">
				<h2 class="eyebrow border-b border-gray-200 px-5 py-2.5 sm:px-8">Payments received</h2>
				<ul class="divide-y divide-gray-100">
					{#each project.payments as payment}
						<li class="px-5 py-3.5 sm:px-8">
							<div class="flex flex-wrap items-baseline justify-between gap-2">
								<p
									class={`num text-base font-semibold ${
										payment.type === 'REFUND' ? 'text-amber-700' : 'text-gray-900'
									}`}
								>
									{payment.type === 'REFUND' ? '−' : ''}{formatMoney(payment.amountCents)}
								</p>
								<p class="num text-xs text-gray-500">{formatDate(payment.paymentDate)}</p>
							</div>
							<p class="mt-1 text-xs text-gray-600">
								{paymentTypeLabel(payment.type)} · {paymentMethodLabel(payment.method)}
								{#if payment.reference}
									· Ref <span class="num">{payment.reference}</span>
								{/if}
								{#if payment.payerName}
									· {payment.payerName}
								{/if}
							</p>
							{#if payment.proofAvailable}
								<!-- Sized for a thumb: clients open this page on a phone. -->
								<a
									href={`/p/${data.token}/proof/${payment.id}`}
									target="_blank"
									rel="noopener"
									class="mt-0.5 inline-flex min-h-10 items-center text-xs font-medium text-blue-700 hover:text-blue-800"
								>
									View payment proof<span class="sr-only"> (opens in a new tab)</span>
								</a>
							{/if}
						</li>
					{/each}
				</ul>
			</section>
		{/if}

		{#if project.timeline.length > 0}
			<section class="border-x border-t border-gray-200 bg-white">
				<h2 class="eyebrow border-b border-gray-200 px-5 py-2.5 sm:px-8">Timeline</h2>
				<ol class="divide-y divide-gray-100">
					{#each project.timeline as event}
						<li class="flex items-baseline justify-between gap-4 px-5 py-2.5 sm:px-8">
							<p class="text-sm text-gray-800">{event.description}</p>
							<p class="num shrink-0 text-xs text-gray-500">
								{formatDateTime(event.createdAt, data.timeZone)}
							</p>
						</li>
					{/each}
				</ol>
			</section>
		{/if}

		<footer
			class="rounded-b-lg border border-gray-200 bg-white px-5 py-4 text-xs text-gray-500 sm:px-8"
		>
			<p>
				Last updated
				<span class="num">{formatDateTime(project.updatedAt, data.timeZone)}</span>
			</p>
			<p class="mt-1">This page is read-only and shows only what has been shared with you.</p>
		</footer>
	</div>
</div>
