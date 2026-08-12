import type {
	AdjustmentCalcType,
	AdjustmentType,
	PaymentRecordStatus,
	PaymentStatus,
	PaymentType
} from '$lib/types';

export interface ItemLike {
	quantity: number;
	unitPriceCents: number;
}

export interface AdjustmentLike {
	id?: string;
	label?: string;
	type: AdjustmentType;
	calcType: AdjustmentCalcType;
	valueBps: number | null;
	amountCents: number | null;
	sortOrder?: number;
}

export interface PaymentLike {
	amountCents: number;
	type: PaymentType;
	status: PaymentRecordStatus;
}

export interface AdjustmentLine {
	/** Present when the line came from a stored row, so the UI can link to it. */
	id: string | null;
	label: string;
	type: AdjustmentType;
	calcType: AdjustmentCalcType;
	magnitudeCents: number;
	signedCents: number;
	isDiscount: boolean;
	/** The rate as entered, in basis points. Null for fixed-amount adjustments. */
	valueBps: number | null;
	/**
	 * What the percentage was applied to. Percentages always run against the
	 * subtotal, never a running total, so a 15% discount on a 45,000 subtotal is
	 * 6,750 no matter what charges sit above it. The UI shows this so a reader
	 * does not have to assume which base was used.
	 */
	baseCents: number;
}

export interface ProjectFinancials {
	subtotalCents: number;
	adjustments: AdjustmentLine[];
	chargesCents: number;
	discountsCents: number;
	totalCents: number;
	paidInCents: number;
	refundedCents: number;
	netPaidCents: number;
	remainingCents: number;
	outstandingCents: number;
	paymentPercentage: number;
	paymentStatus: PaymentStatus;
}

const ADJUSTMENT_SIGN: Record<AdjustmentType, 1 | -1> = {
	RUSH_FEE: 1,
	TAX: 1,
	SURCHARGE: 1,
	OTHER: 1,
	DISCOUNT: -1
};

/** Computes the signed adjustment amount in centavos against a subtotal. */
export function adjustmentAmountCents(
	adjustment: AdjustmentLike,
	subtotalCents: number
): number | null {
	const sign = ADJUSTMENT_SIGN[adjustment.type];
	if (adjustment.calcType === 'PERCENTAGE') {
		if (adjustment.valueBps == null) return null;
		const magnitude = Math.round((subtotalCents * adjustment.valueBps) / 10_000);
		return sign * magnitude;
	}
	if (adjustment.amountCents == null) return null;
	return sign * Math.abs(adjustment.amountCents);
}

export function calculateSubtotalCents(items: ItemLike[]): number {
	return items.reduce((sum, item) => sum + item.quantity * item.unitPriceCents, 0);
}

export function calculatePaymentStatus(totalCents: number, netPaidCents: number): PaymentStatus {
	if (netPaidCents < totalCents) return netPaidCents <= 0 ? 'UNPAID' : 'PARTIALLY_PAID';
	if (netPaidCents === totalCents) return 'PAID';
	return 'OVERPAID';
}

/**
 * Recomputes every derived financial value from the underlying records.
 * All amounts are integers in centavos; the server never trusts client totals.
 */
export function calculateProjectFinancials(
	items: ItemLike[],
	adjustments: AdjustmentLike[],
	payments: PaymentLike[]
): ProjectFinancials {
	const subtotalCents = calculateSubtotalCents(items);

	const sorted = [...adjustments].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
	const lines: AdjustmentLine[] = [];
	let chargesCents = 0;
	let discountsCents = 0;
	let totalCents = subtotalCents;

	for (const adj of sorted) {
		const signed = adjustmentAmountCents(adj, subtotalCents);
		if (signed == null) continue;
		const isDiscount = adj.type === 'DISCOUNT';
		const magnitude = Math.abs(signed);
		if (isDiscount) {
			discountsCents += magnitude;
			totalCents -= magnitude;
		} else {
			chargesCents += magnitude;
			totalCents += magnitude;
		}
		lines.push({
			id: adj.id ?? null,
			label: adj.label || adj.type,
			type: adj.type,
			calcType: adj.calcType,
			magnitudeCents: magnitude,
			signedCents: signed,
			isDiscount,
			valueBps: adj.calcType === 'PERCENTAGE' ? adj.valueBps : null,
			baseCents: subtotalCents
		});
	}

	let paidInCents = 0;
	let refundedCents = 0;
	for (const payment of payments) {
		if (payment.status !== 'ACTIVE') continue;
		if (payment.type === 'REFUND') refundedCents += payment.amountCents;
		else paidInCents += payment.amountCents;
	}

	const netPaidCents = paidInCents - refundedCents;
	const remainingCents = totalCents - netPaidCents;
	const paymentPercentage =
		totalCents <= 0
			? netPaidCents > 0
				? 100
				: 0
			: Math.max(0, Math.round((netPaidCents / totalCents) * 10_000) / 100);

	return {
		subtotalCents,
		adjustments: lines,
		chargesCents,
		discountsCents,
		totalCents,
		paidInCents,
		refundedCents,
		netPaidCents,
		remainingCents,
		outstandingCents: Math.max(0, remainingCents),
		paymentPercentage,
		paymentStatus: calculatePaymentStatus(totalCents, netPaidCents)
	};
}
