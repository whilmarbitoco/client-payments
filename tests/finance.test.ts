import { describe, expect, it } from 'vitest';
import {
	calculateProjectFinancials,
	calculateSubtotalCents,
	calculatePaymentStatus
} from '../src/lib/server/finance';
import type { AdjustmentCalcType, AdjustmentType } from '../src/lib/types';

const baseItems = [
	{ quantity: 1, unitPriceCents: 3_000_000 }, // App Development
	{ quantity: 1, unitPriceCents: 1_000_000 }, // Hosting
	{ quantity: 1, unitPriceCents: 500_000 } // Domain
];

const pct = (valueBps: number, type: AdjustmentType = 'RUSH_FEE', label = '') => ({
	label: label || type.toLowerCase(),
	type,
	calcType: 'PERCENTAGE' as AdjustmentCalcType,
	valueBps,
	amountCents: null,
	sortOrder: 0
});

const fixed = (amountCents: number, type: AdjustmentType, label = '') => ({
	label: label || type.toLowerCase(),
	type,
	calcType: 'FIXED' as AdjustmentCalcType,
	valueBps: null,
	amountCents,
	sortOrder: 0
});

describe('calculateSubtotalCents', () => {
	it('sums quantity × unit price across items', () => {
		expect(calculateSubtotalCents(baseItems)).toBe(4_500_000);
		expect(calculateSubtotalCents([{ quantity: 2, unitPriceCents: 1_500 }])).toBe(3_000);
		expect(calculateSubtotalCents([])).toBe(0);
	});
});

describe('adjustments', () => {
	it('applies a percentage rush fee against the subtotal', () => {
		const f = calculateProjectFinancials(baseItems, [pct(200)], []);
		expect(f.subtotalCents).toBe(4_500_000);
		expect(f.chargesCents).toBe(90_000);
		expect(f.totalCents).toBe(4_590_000);
	});

	it('applies a fixed rush fee', () => {
		const f = calculateProjectFinancials(baseItems, [fixed(50_000, 'RUSH_FEE')], []);
		expect(f.chargesCents).toBe(50_000);
		expect(f.totalCents).toBe(4_550_000);
	});

	it('applies a percentage discount', () => {
		const f = calculateProjectFinancials(baseItems, [pct(1000, 'DISCOUNT')], []);
		expect(f.discountsCents).toBe(450_000);
		expect(f.totalCents).toBe(4_050_000);
	});

	it('applies a fixed discount', () => {
		const f = calculateProjectFinancials(baseItems, [fixed(100_000, 'DISCOUNT')], []);
		expect(f.discountsCents).toBe(100_000);
		expect(f.totalCents).toBe(4_400_000);
	});

	it('handles multiple adjustments (rush 2% + discount 10%)', () => {
		const f = calculateProjectFinancials(baseItems, [pct(200), pct(1000, 'DISCOUNT')], []);
		expect(f.subtotalCents).toBe(4_500_000);
		expect(f.chargesCents).toBe(90_000);
		expect(f.discountsCents).toBe(450_000);
		expect(f.totalCents).toBe(4_140_000); // ₱41,400
	});
});

describe('payments', () => {
	const financials = calculateProjectFinancials(baseItems, [pct(200), pct(1000, 'DISCOUNT')], []);

	it('reports unpaid for no payments', () => {
		expect(financials.paymentStatus).toBe('UNPAID');
		expect(financials.netPaidCents).toBe(0);
	});

	it('reports partial payment', () => {
		const f = calculateProjectFinancials(
			baseItems,
			[pct(200), pct(1000, 'DISCOUNT')],
			[{ amountCents: 2_500_000, type: 'DOWN_PAYMENT', status: 'ACTIVE' }]
		);
		expect(f.netPaidCents).toBe(2_500_000);
		expect(f.remainingCents).toBe(1_640_000);
		expect(f.outstandingCents).toBe(1_640_000);
		expect(f.paymentPercentage).toBeCloseTo(60.39, 1);
		expect(f.paymentStatus).toBe('PARTIALLY_PAID');
	});

	it('reports full payment', () => {
		const f = calculateProjectFinancials(
			baseItems,
			[pct(200), pct(1000, 'DISCOUNT')],
			[{ amountCents: 4_140_000, type: 'FULL_PAYMENT', status: 'ACTIVE' }]
		);
		expect(f.paymentStatus).toBe('PAID');
		expect(f.remainingCents).toBe(0);
	});

	it('reports overpayment', () => {
		const f = calculateProjectFinancials(
			baseItems,
			[pct(200), pct(1000, 'DISCOUNT')],
			[{ amountCents: 5_000_000, type: 'FULL_PAYMENT', status: 'ACTIVE' }]
		);
		expect(f.paymentStatus).toBe('OVERPAID');
	});

	it('ignores voided payments', () => {
		const f = calculateProjectFinancials(
			baseItems,
			[],
			[
				{ amountCents: 1_000_000, type: 'INSTALLMENT', status: 'ACTIVE' },
				{ amountCents: 5_000_000, type: 'FULL_PAYMENT', status: 'VOIDED' }
			]
		);
		expect(f.netPaidCents).toBe(1_000_000);
	});

	it('subtracts refunds from the net paid amount', () => {
		const f = calculateProjectFinancials(
			baseItems,
			[],
			[
				{ amountCents: 4_500_000, type: 'FULL_PAYMENT', status: 'ACTIVE' },
				{ amountCents: 500_000, type: 'REFUND', status: 'ACTIVE' }
			]
		);
		expect(f.paidInCents).toBe(4_500_000);
		expect(f.refundedCents).toBe(500_000);
		expect(f.netPaidCents).toBe(4_000_000);
		expect(f.paymentStatus).toBe('PARTIALLY_PAID');
	});
});

describe('calculatePaymentStatus', () => {
	it('derives each status', () => {
		expect(calculatePaymentStatus(1_000, 0)).toBe('UNPAID');
		expect(calculatePaymentStatus(1_000, 500)).toBe('PARTIALLY_PAID');
		expect(calculatePaymentStatus(1_000, 1_000)).toBe('PAID');
		expect(calculatePaymentStatus(1_000, 1_200)).toBe('OVERPAID');
	});
});

describe('percentage base', () => {
	/**
	 * The summary and the adjustments card both now print "15.00% of X", so the
	 * rule that X is the subtotal — not the charge-inflated running total — is a
	 * claim the UI makes to the client and has to stay true.
	 */
	it('applies percentages to the subtotal, not to a running total', () => {
		const result = calculateProjectFinancials(
			[{ quantity: 1, unitPriceCents: 2_900_000 }],
			[
				{
					label: 'Rush fee',
					type: 'RUSH_FEE',
					calcType: 'PERCENTAGE',
					valueBps: 1000,
					amountCents: null,
					sortOrder: 0
				},
				{
					label: 'Discount',
					type: 'DISCOUNT',
					calcType: 'PERCENTAGE',
					valueBps: 1500,
					amountCents: null,
					sortOrder: 1
				}
			],
			[]
		);

		const [rush, discount] = result.adjustments;

		// 10% and 15% of 29,000 — the discount ignores the rush fee above it.
		expect(rush.magnitudeCents).toBe(290_000);
		expect(discount.magnitudeCents).toBe(435_000);
		expect(discount.magnitudeCents).not.toBe(Math.round(3_190_000 * 0.15));

		// Both report the base they were measured against.
		expect(rush.baseCents).toBe(2_900_000);
		expect(discount.baseCents).toBe(2_900_000);
		expect(discount.valueBps).toBe(1500);

		expect(result.totalCents).toBe(2_900_000 + 290_000 - 435_000);
	});

	it('leaves valueBps null on fixed adjustments so the UI shows no rate', () => {
		const result = calculateProjectFinancials(
			[{ quantity: 1, unitPriceCents: 100_000 }],
			[
				{
					label: 'Setup',
					type: 'SURCHARGE',
					calcType: 'FIXED',
					valueBps: null,
					amountCents: 25_000,
					sortOrder: 0
				}
			],
			[]
		);

		expect(result.adjustments[0].valueBps).toBeNull();
		expect(result.adjustments[0].magnitudeCents).toBe(25_000);
	});
});
