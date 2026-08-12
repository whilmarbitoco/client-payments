import {
	calculateScheduleStatuses,
	type ScheduleLike,
	type SchedulePaymentLike
} from '$lib/server/schedule';
import { daysBetween, isAfter } from '$lib/utils/dates';

/**
 * How late the money is, rather than how much of it there is.
 *
 * `PARTIALLY_PAID` reads the same on day two and on day ninety, so it answers
 * "what state is this in" and never "who do I chase today". Everything here is
 * derived from records the app already stores; `today` is passed in so nothing
 * is ever computed from the browser clock.
 */
export type Urgency = 'NONE' | 'DUE_SOON' | 'OVERDUE' | 'STALE';

/** A project with no schedule is only nagged about after this long. */
export const STALE_AFTER_DAYS = 30;

/** How far ahead counts as "due soon". */
export const DUE_SOON_WITHIN_DAYS = 7;

export interface CollectionInfo {
	lastPaymentDate: string | null;
	/** Null when nothing has ever been paid. */
	daysSinceLastPayment: number | null;
	/** Age of the oldest past-due schedule entry that still owes money. */
	daysOverdue: number;
	overdueAmountCents: number;
	nextDueDate: string | null;
	nextDueAmountCents: number;
	/** Days from `today` to the next due entry. Null when nothing is scheduled. */
	daysUntilNextDue: number | null;
	urgency: Urgency;
}

export interface CollectionInput {
	payments: SchedulePaymentLike[];
	schedules: ScheduleLike[];
	/** From the financial layer — what is still owed on the project overall. */
	outstandingCents: number;
	startDate: string | null;
	today: string;
}

const EMPTY: CollectionInfo = {
	lastPaymentDate: null,
	daysSinceLastPayment: null,
	daysOverdue: 0,
	overdueAmountCents: 0,
	nextDueDate: null,
	nextDueAmountCents: 0,
	daysUntilNextDue: null,
	urgency: 'NONE'
};

export function calculateCollection(input: CollectionInput): CollectionInfo {
	const { payments, schedules, outstandingCents, startDate, today } = input;

	// Money that arrived. A refund or a voided payment must not reset the clock,
	// which is the same rule the financial layer applies.
	const received = payments
		.filter((p) => p.status === 'ACTIVE' && p.type !== 'REFUND')
		.map((p) => p.paymentDate)
		.sort();
	const lastPaymentDate = received.length > 0 ? received[received.length - 1] : null;
	const daysSinceLastPayment = lastPaymentDate ? daysBetween(lastPaymentDate, today) : null;

	// Reuse the schedule layer's allocation so the figures here and the ones on
	// the schedule card come from the same arithmetic.
	const allocation = new Map(
		calculateScheduleStatuses(schedules, payments, today).map((s) => [s.scheduleId, s])
	);

	let overdueAmountCents = 0;
	let oldestOverdueDue: string | null = null;
	let nextDueDate: string | null = null;
	let nextDueAmountCents = 0;

	for (const schedule of schedules) {
		if (schedule.cancelledAt) continue;
		const allocated = allocation.get(schedule.id)?.allocatedCents ?? 0;
		const shortfall = schedule.expectedAmountCents - allocated;
		if (shortfall <= 0 || !schedule.dueDate) continue;

		if (isAfter(today, schedule.dueDate)) {
			// Past due and still short. Note this deliberately includes entries the
			// schedule card labels PARTIALLY_PAID — part-paid and late is still late.
			overdueAmountCents += shortfall;
			if (!oldestOverdueDue || schedule.dueDate < oldestOverdueDue) {
				oldestOverdueDue = schedule.dueDate;
			}
		} else if (!nextDueDate || schedule.dueDate < nextDueDate) {
			nextDueDate = schedule.dueDate;
			nextDueAmountCents = shortfall;
		}
	}

	const daysOverdue = oldestOverdueDue ? daysBetween(oldestOverdueDue, today) : 0;
	const hasSchedule = schedules.some((s) => !s.cancelledAt && s.expectedAmountCents > 0);

	return {
		...EMPTY,
		lastPaymentDate,
		daysSinceLastPayment,
		daysOverdue,
		overdueAmountCents,
		nextDueDate,
		nextDueAmountCents,
		daysUntilNextDue: nextDueDate ? daysBetween(today, nextDueDate) : null,
		urgency: urgencyOf({
			overdueAmountCents,
			nextDueDate,
			hasSchedule,
			outstandingCents,
			daysSinceLastPayment,
			lastPaymentDate,
			startDate,
			today
		})
	};
}

function urgencyOf(input: {
	overdueAmountCents: number;
	nextDueDate: string | null;
	hasSchedule: boolean;
	outstandingCents: number;
	daysSinceLastPayment: number | null;
	lastPaymentDate: string | null;
	startDate: string | null;
	today: string;
}): Urgency {
	if (input.overdueAmountCents > 0) return 'OVERDUE';

	if (input.nextDueDate && daysBetween(input.today, input.nextDueDate) <= DUE_SOON_WITHIN_DAYS) {
		return 'DUE_SOON';
	}

	// Most freelance projects never get a schedule, so nothing above can fire and
	// the project just quietly ages. This is the case that earns the feature.
	if (!input.hasSchedule && input.outstandingCents > 0) {
		if (input.daysSinceLastPayment !== null) {
			return input.daysSinceLastPayment > STALE_AFTER_DAYS ? 'STALE' : 'NONE';
		}
		if (input.startDate && daysBetween(input.startDate, input.today) > STALE_AFTER_DAYS) {
			return 'STALE';
		}
	}

	return 'NONE';
}
