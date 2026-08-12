import type { CollectionInfo } from '$lib/server/collection';
import type {
	AdjustmentType,
	ClientStatus,
	FileCategory,
	DeliveryStatus,
	MilestoneStatus,
	PaymentMethod,
	PaymentRecordStatus,
	PaymentStatus,
	PaymentType,
	ProjectStatus,
	ScheduleStatus
} from '$lib/types';

export type BadgeVariant = 'green' | 'amber' | 'red' | 'blue' | 'gray' | 'purple';

/*
 * Badges are flat and bordered rather than pill-shaped, and each carries a
 * status dot so meaning survives without colour vision.
 */
export const badgeClasses: Record<BadgeVariant, string> = {
	green: 'border-green-200 bg-green-50 text-green-800',
	amber: 'border-amber-200 bg-amber-50 text-amber-700',
	red: 'border-red-200 bg-red-50 text-red-700',
	blue: 'border-blue-200 bg-blue-50 text-blue-800',
	gray: 'border-gray-200 bg-gray-100 text-gray-600',
	purple: 'border-purple-50 bg-purple-50 text-purple-700'
};

export const badgeDotClasses: Record<BadgeVariant, string> = {
	green: 'bg-green-600',
	amber: 'bg-amber-600',
	red: 'bg-red-600',
	blue: 'bg-blue-600',
	gray: 'bg-gray-400',
	purple: 'bg-purple-600'
};

export function clientStatusMeta(status: ClientStatus): { label: string; variant: BadgeVariant } {
	return status === 'ACTIVE'
		? { label: 'Active', variant: 'green' }
		: { label: 'Archived', variant: 'gray' };
}

export function projectStatusMeta(status: ProjectStatus): { label: string; variant: BadgeVariant } {
	switch (status) {
		case 'DRAFT':
			return { label: 'Draft', variant: 'gray' };
		case 'ACTIVE':
			return { label: 'Active', variant: 'blue' };
		case 'ON_HOLD':
			return { label: 'On hold', variant: 'amber' };
		case 'COMPLETED':
			return { label: 'Completed', variant: 'green' };
		case 'CANCELLED':
			return { label: 'Cancelled', variant: 'red' };
	}
}

export function paymentMethodLabel(method: PaymentMethod): string {
	switch (method) {
		case 'GCASH':
			return 'GCash';
		case 'MAYA':
			return 'Maya';
		case 'CASH':
			return 'Cash';
		case 'BANK_TRANSFER':
			return 'Bank transfer';
		case 'OTHER':
			return 'Other';
	}
}

export function paymentTypeLabel(type: PaymentType): string {
	switch (type) {
		case 'DOWN_PAYMENT':
			return 'Down payment';
		case 'INSTALLMENT':
			return 'Installment';
		case 'MILESTONE':
			return 'Milestone';
		case 'FULL_PAYMENT':
			return 'Full payment';
		case 'ADDITIONAL_PAYMENT':
			return 'Additional';
		case 'REFUND':
			return 'Refund';
		case 'OTHER':
			return 'Other';
	}
}

export function paymentStatusMeta(status: PaymentRecordStatus): {
	label: string;
	variant: BadgeVariant;
} {
	return status === 'ACTIVE'
		? { label: 'Active', variant: 'green' }
		: { label: 'Voided', variant: 'red' };
}

export function derivedPaymentStatusMeta(status: PaymentStatus): {
	label: string;
	variant: BadgeVariant;
} {
	switch (status) {
		case 'UNPAID':
			return { label: 'Unpaid', variant: 'red' };
		case 'PARTIALLY_PAID':
			return { label: 'Partially paid', variant: 'amber' };
		case 'PAID':
			return { label: 'Paid', variant: 'green' };
		case 'OVERPAID':
			return { label: 'Overpaid', variant: 'purple' };
	}
}

export function milestoneStatusMeta(status: MilestoneStatus): {
	label: string;
	variant: BadgeVariant;
} {
	switch (status) {
		case 'PENDING':
			return { label: 'Pending', variant: 'gray' };
		case 'IN_PROGRESS':
			return { label: 'In progress', variant: 'blue' };
		case 'COMPLETED':
			return { label: 'Completed', variant: 'green' };
		case 'SKIPPED':
			return { label: 'Skipped', variant: 'amber' };
	}
}

export function deliveryStatusMeta(status: DeliveryStatus | null): {
	label: string;
	variant: BadgeVariant;
} {
	if (!status) return { label: 'No delivery date', variant: 'gray' };
	switch (status) {
		case 'ON_TRACK':
			return { label: 'On track', variant: 'blue' };
		case 'DUE_TODAY':
			return { label: 'Due today', variant: 'amber' };
		case 'OVERDUE':
			return { label: 'Overdue', variant: 'red' };
		case 'COMPLETED_EARLY':
			return { label: 'Completed early', variant: 'green' };
		case 'COMPLETED_ON_TIME':
			return { label: 'Completed on time', variant: 'green' };
		case 'COMPLETED_LATE':
			return { label: 'Completed late', variant: 'amber' };
	}
}

export function scheduleStatusMeta(status: ScheduleStatus): {
	label: string;
	variant: BadgeVariant;
} {
	switch (status) {
		case 'PENDING':
			return { label: 'Pending', variant: 'gray' };
		case 'PARTIALLY_PAID':
			return { label: 'Partially paid', variant: 'amber' };
		case 'PAID':
			return { label: 'Paid', variant: 'green' };
		case 'OVERDUE':
			return { label: 'Overdue', variant: 'red' };
		case 'CANCELLED':
			return { label: 'Cancelled', variant: 'gray' };
	}
}

export function adjustmentTypeLabel(type: AdjustmentType): string {
	switch (type) {
		case 'RUSH_FEE':
			return 'Rush fee';
		case 'DISCOUNT':
			return 'Discount';
		case 'TAX':
			return 'Tax';
		case 'SURCHARGE':
			return 'Surcharge';
		case 'OTHER':
			return 'Other';
	}
}

export function fileCategoryLabel(category: FileCategory): string {
	switch (category) {
		case 'PAYMENT_PROOF':
			return 'Payment proof';
		case 'CONTRACT':
			return 'Contract';
		case 'RECEIPT':
			return 'Receipt';
		case 'PROJECT_DOCUMENT':
			return 'Project document';
		case 'OTHER':
			return 'Other';
	}
}

/** Formats an activity event type for display, e.g. `PAYMENT_CREATED`. */
export function eventTypeLabel(eventType: string): string {
	return eventType
		.toLowerCase()
		.split('_')
		.join(' ')
		.replace(/^./, (c) => c.toUpperCase());
}

/** Formats a byte count, e.g. 20481 -> "20 KB". */
export function formatBytes(bytes: number): string {
	if (bytes < 1024) return `${bytes} B`;
	if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
	return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * One short phrase describing how late the money is, or null when there is
 * nothing worth saying. Lives here rather than beside the calculation so that
 * components can import it — `$lib/server` is server-only, and only the type
 * crosses that boundary.
 */
export function collectionNote(info: CollectionInfo): string | null {
	switch (info.urgency) {
		case 'OVERDUE':
			return `${info.daysOverdue} ${info.daysOverdue === 1 ? 'day' : 'days'} overdue`;
		case 'DUE_SOON': {
			const days = info.daysUntilNextDue ?? 0;
			return days <= 0 ? 'Due today' : `Due in ${days} ${days === 1 ? 'day' : 'days'}`;
		}
		case 'STALE':
			return info.daysSinceLastPayment === null
				? 'No payments yet'
				: `Last paid ${info.daysSinceLastPayment} days ago`;
		default:
			return null;
	}
}
