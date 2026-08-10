export const CLIENT_STATUSES = ['ACTIVE', 'ARCHIVED'] as const;
export type ClientStatus = (typeof CLIENT_STATUSES)[number];

export const PROJECT_STATUSES = ['DRAFT', 'ACTIVE', 'ON_HOLD', 'COMPLETED', 'CANCELLED'] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const PAYMENT_METHODS = ['GCASH', 'CASH', 'BANK_TRANSFER', 'MAYA', 'OTHER'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_TYPES = [
	'DOWN_PAYMENT',
	'INSTALLMENT',
	'MILESTONE',
	'FULL_PAYMENT',
	'ADDITIONAL_PAYMENT',
	'REFUND',
	'OTHER'
] as const;
export type PaymentType = (typeof PAYMENT_TYPES)[number];

export const PAYMENT_RECORD_STATUSES = ['ACTIVE', 'VOIDED'] as const;
export type PaymentRecordStatus = (typeof PAYMENT_RECORD_STATUSES)[number];

export const ADJUSTMENT_TYPES = ['RUSH_FEE', 'DISCOUNT', 'TAX', 'SURCHARGE', 'OTHER'] as const;
export type AdjustmentType = (typeof ADJUSTMENT_TYPES)[number];

export const ADJUSTMENT_CALC_TYPES = ['PERCENTAGE', 'FIXED'] as const;
export type AdjustmentCalcType = (typeof ADJUSTMENT_CALC_TYPES)[number];

export const MILESTONE_STATUSES = ['PENDING', 'IN_PROGRESS', 'COMPLETED', 'SKIPPED'] as const;
export type MilestoneStatus = (typeof MILESTONE_STATUSES)[number];

export const FILE_CATEGORIES = [
	'PAYMENT_PROOF',
	'CONTRACT',
	'RECEIPT',
	'PROJECT_DOCUMENT',
	'OTHER'
] as const;
export type FileCategory = (typeof FILE_CATEGORIES)[number];

export const FILE_VISIBILITIES = ['PRIVATE', 'PUBLIC'] as const;
export type FileVisibility = (typeof FILE_VISIBILITIES)[number];

export const ACTIVITY_VISIBILITIES = ['INTERNAL', 'PUBLIC'] as const;
export type ActivityVisibility = (typeof ACTIVITY_VISIBILITIES)[number];

export const PAYMENT_STATUSES = ['UNPAID', 'PARTIALLY_PAID', 'PAID', 'OVERPAID'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const SCHEDULE_STATUSES = [
	'PENDING',
	'PARTIALLY_PAID',
	'PAID',
	'OVERDUE',
	'CANCELLED'
] as const;
export type ScheduleStatus = (typeof SCHEDULE_STATUSES)[number];

export const DELIVERY_STATUSES = [
	'ON_TRACK',
	'DUE_TODAY',
	'OVERDUE',
	'COMPLETED_EARLY',
	'COMPLETED_ON_TIME',
	'COMPLETED_LATE'
] as const;
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];

export type ProjectProgress = number | null;
