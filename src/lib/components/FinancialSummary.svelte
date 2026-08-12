<script lang="ts">
	import Badge from '$lib/components/Badge.svelte';
	import { derivedPaymentStatusMeta } from '$lib/utils/labels';
	import { formatBps, formatMoney, formatPercent } from '$lib/utils/money';
	import type { AdjustmentLine } from '$lib/server/finance';
	import type { PaymentStatus } from '$lib/types';

	interface Financials {
		subtotalCents: number;
		adjustments: AdjustmentLine[];
		totalCents: number;
		netPaidCents: number;
		refundedCents: number;
		remainingCents: number;
		paymentPercentage: number;
		paymentStatus: PaymentStatus;
	}

	let { financials }: { financials: Financials } = $props();

	const meta = $derived(derivedPaymentStatusMeta(financials.paymentStatus));
	const charges = $derived(financials.adjustments.filter((a) => !a.isDiscount));
	const discounts = $derived(financials.adjustments.filter((a) => a.isDiscount));
	const settled = $derived(financials.remainingCents <= 0);
	const collected = $derived(Math.min(100, Math.max(0, financials.paymentPercentage)));
</script>

{#snippet basis(line: AdjustmentLine)}
	{#if line.calcType === 'PERCENTAGE' && line.valueBps !== null}
		<span class="mt-0.5 block text-xs text-gray-500">
			<span class="num">{formatBps(line.valueBps)}</span> of
			<span class="num">{formatMoney(line.baseCents)}</span>
		</span>
	{/if}
{/snippet}

<!--
	Set as an accounting statement: labels left, leader dots, figures right in
	tabular monospace, a rule closing the cost column and a double rule under the
	balance — the line the reader actually came for.
-->
<div class="p-4 md:p-5">
	<dl class="text-sm">
		<div class="flex items-baseline">
			<dt class="text-gray-600">Subtotal</dt>
			<span class="leader" aria-hidden="true"></span>
			<dd class="num text-gray-900">{formatMoney(financials.subtotalCents)}</dd>
		</div>

		{#each charges as line}
			<div class="mt-1.5 flex items-baseline">
				<dt class="text-gray-600">
					{line.label}
					{@render basis(line)}
				</dt>
				<span class="leader" aria-hidden="true"></span>
				<dd class="num text-gray-900">+{formatMoney(line.magnitudeCents)}</dd>
			</div>
		{/each}

		{#each discounts as line}
			<div class="mt-1.5 flex items-baseline">
				<dt class="text-gray-600">
					{line.label}
					{@render basis(line)}
				</dt>
				<span class="leader" aria-hidden="true"></span>
				<dd class="num text-green-700">−{formatMoney(line.magnitudeCents)}</dd>
			</div>
		{/each}

		<div class="rule-total mt-3 flex items-baseline pt-3">
			<dt class="font-semibold text-gray-900">Total</dt>
			<span class="leader" aria-hidden="true"></span>
			<dd class="num text-base font-semibold text-gray-900">
				{formatMoney(financials.totalCents)}
			</dd>
		</div>

		<div class="mt-3 flex items-baseline">
			<dt class="text-gray-600">Paid</dt>
			<span class="leader" aria-hidden="true"></span>
			<dd class="num text-gray-900">{formatMoney(financials.netPaidCents)}</dd>
		</div>

		{#if financials.refundedCents > 0}
			<div class="mt-1.5 flex items-baseline">
				<dt class="text-gray-600">Refunded</dt>
				<span class="leader" aria-hidden="true"></span>
				<dd class="num text-amber-700">−{formatMoney(financials.refundedCents)}</dd>
			</div>
		{/if}

		<div class="rule-final mt-3 flex items-baseline pt-3">
			<dt class="font-semibold text-gray-900">
				{financials.remainingCents < 0 ? 'Overpaid by' : 'Balance due'}
			</dt>
			<span class="leader" aria-hidden="true"></span>
			<dd class={`num text-lg font-semibold ${settled ? 'text-green-700' : 'text-red-700'}`}>
				{formatMoney(Math.abs(financials.remainingCents))}
			</dd>
		</div>
	</dl>

	<div class="mt-5">
		<div
			class="h-1.5 w-full overflow-hidden rounded-sm bg-gray-200"
			role="progressbar"
			aria-label="Payment progress"
			aria-valuenow={Math.round(collected)}
			aria-valuemin={0}
			aria-valuemax={100}
			aria-valuetext={`${formatPercent(financials.paymentPercentage)} collected`}
		>
			<div
				class="h-full rounded-sm bg-green-600 transition-[width] duration-300"
				style={`width: ${collected}%`}
			></div>
		</div>
		<div class="mt-2 flex items-center justify-between gap-3">
			<Badge label={meta.label} variant={meta.variant} size="sm" />
			<span class="text-xs text-gray-500">
				<span class="num text-gray-700">{formatPercent(financials.paymentPercentage)}</span> collected
			</span>
		</div>
	</div>
</div>
