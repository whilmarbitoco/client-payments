import type { PaymentRecordStatus, PaymentType, ScheduleStatus } from '$lib/types';
import { isAfter } from '$lib/utils/dates';

export interface ScheduleLike {
	id: string;
	expectedAmountCents: number;
	dueDate: string | null;
	sortOrder: number;
	cancelledAt: Date | string | null;
}

export interface SchedulePaymentLike {
	amountCents: number;
	type: PaymentType;
	status: PaymentRecordStatus;
	paymentDate: string;
	createdAt: Date | string;
}

export interface ScheduleStatusInfo {
	scheduleId: string;
	allocatedCents: number;
	status: ScheduleStatus;
}

/**
 * Allocates the project's net paid amount across schedule entries in
 * chronological (due date, then sort order) FIFO order.
 */
export function allocatePaymentsToSchedules(
	schedules: ScheduleLike[],
	payments: SchedulePaymentLike[]
): Map<string, number> {
	const active = payments
		.filter((p) => p.status === 'ACTIVE')
		.sort(
			(a, b) =>
				a.paymentDate.localeCompare(b.paymentDate) ||
				String(a.createdAt).localeCompare(String(b.createdAt))
		);

	const pool = active.reduce((sum, p) => {
		const contribution = p.type === 'REFUND' ? -p.amountCents : p.amountCents;
		return sum + contribution;
	}, 0);

	const sortedSchedules = [...schedules]
		.filter((s) => !s.cancelledAt)
		.sort(
			(a, b) =>
				(a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') || a.sortOrder - b.sortOrder
		);

	const result = new Map<string, number>();
	let remaining = Math.max(0, pool);
	for (const schedule of sortedSchedules) {
		const allocated = Math.min(schedule.expectedAmountCents, remaining);
		result.set(schedule.id, allocated);
		remaining -= allocated;
	}
	return result;
}

/** Derives the status of a single schedule entry from its allocation. */
export function calculateScheduleStatus(
	schedule: ScheduleLike,
	allocatedCents: number,
	today: string
): ScheduleStatus {
	if (schedule.cancelledAt) return 'CANCELLED';
	if (schedule.expectedAmountCents <= 0) return 'PENDING';
	if (allocatedCents >= schedule.expectedAmountCents) return 'PAID';
	if (allocatedCents > 0) return 'PARTIALLY_PAID';
	if (schedule.dueDate && isAfter(today, schedule.dueDate)) return 'OVERDUE';
	return 'PENDING';
}

/** Computes allocation + derived status for every schedule entry of a project. */
export function calculateScheduleStatuses(
	schedules: ScheduleLike[],
	payments: SchedulePaymentLike[],
	today: string
): ScheduleStatusInfo[] {
	const allocation = allocatePaymentsToSchedules(schedules, payments);
	return schedules.map((schedule) => ({
		scheduleId: schedule.id,
		allocatedCents: allocation.get(schedule.id) ?? 0,
		status: calculateScheduleStatus(schedule, allocation.get(schedule.id) ?? 0, today)
	}));
}
