import { describe, expect, it } from 'vitest';
import { calculateCollection, type CollectionInput } from '../src/lib/server/collection';
import { collectionNote } from '../src/lib/utils/labels';
import type { ScheduleLike, SchedulePaymentLike } from '../src/lib/server/schedule';

const TODAY = '2026-08-01';

const payment = (overrides: Partial<SchedulePaymentLike> = {}): SchedulePaymentLike => ({
	amountCents: 1_000_000,
	type: 'INSTALLMENT',
	status: 'ACTIVE',
	paymentDate: '2026-07-01',
	createdAt: '2026-07-01T00:00:00Z',
	...overrides
});

const schedule = (overrides: Partial<ScheduleLike> = {}): ScheduleLike => ({
	id: 'sched-1',
	expectedAmountCents: 1_000_000,
	dueDate: '2026-08-15',
	sortOrder: 0,
	cancelledAt: null,
	...overrides
});

const input = (overrides: Partial<CollectionInput> = {}): CollectionInput => ({
	payments: [],
	schedules: [],
	outstandingCents: 1_000_000,
	startDate: '2026-06-01',
	today: TODAY,
	...overrides
});

describe('last payment', () => {
	it('reports nothing when the project has never been paid', () => {
		const result = calculateCollection(input({ schedules: [schedule()] }));
		expect(result.lastPaymentDate).toBeNull();
		expect(result.daysSinceLastPayment).toBeNull();
	});

	it('measures from the most recent payment', () => {
		const result = calculateCollection(
			input({
				payments: [payment({ paymentDate: '2026-06-10' }), payment({ paymentDate: '2026-07-22' })],
				schedules: [schedule()]
			})
		);
		expect(result.lastPaymentDate).toBe('2026-07-22');
		expect(result.daysSinceLastPayment).toBe(10);
	});

	it('does not let a refund reset the clock', () => {
		const result = calculateCollection(
			input({
				payments: [
					payment({ paymentDate: '2026-06-10' }),
					payment({ paymentDate: '2026-07-30', type: 'REFUND' })
				],
				schedules: [schedule()]
			})
		);
		expect(result.lastPaymentDate).toBe('2026-06-10');
	});

	it('does not let a voided payment reset the clock', () => {
		const result = calculateCollection(
			input({
				payments: [
					payment({ paymentDate: '2026-06-10' }),
					payment({ paymentDate: '2026-07-30', status: 'VOIDED' })
				],
				schedules: [schedule()]
			})
		);
		expect(result.lastPaymentDate).toBe('2026-06-10');
	});
});

describe('overdue against the schedule', () => {
	it('measures from the oldest past-due entry that still owes money', () => {
		const result = calculateCollection(
			input({
				schedules: [
					schedule({ id: 'a', dueDate: '2026-07-25', expectedAmountCents: 500_000 }),
					schedule({ id: 'b', dueDate: '2026-07-10', expectedAmountCents: 300_000 }),
					schedule({ id: 'c', dueDate: '2026-09-01', expectedAmountCents: 200_000 })
				]
			})
		);

		expect(result.daysOverdue).toBe(22); // from 2026-07-10
		expect(result.overdueAmountCents).toBe(800_000);
		expect(result.urgency).toBe('OVERDUE');
	});

	it('counts a part-paid but past-due entry as still late', () => {
		const result = calculateCollection(
			input({
				payments: [payment({ paymentDate: '2026-07-05', amountCents: 200_000 })],
				schedules: [schedule({ dueDate: '2026-07-10', expectedAmountCents: 500_000 })]
			})
		);

		expect(result.overdueAmountCents).toBe(300_000);
		expect(result.urgency).toBe('OVERDUE');
	});

	it('ignores cancelled and fully paid entries', () => {
		const result = calculateCollection(
			input({
				payments: [payment({ paymentDate: '2026-07-05', amountCents: 500_000 })],
				schedules: [
					schedule({ id: 'paid', dueDate: '2026-07-10', expectedAmountCents: 500_000 }),
					schedule({
						id: 'cancelled',
						dueDate: '2026-07-01',
						expectedAmountCents: 900_000,
						cancelledAt: '2026-07-02T00:00:00Z'
					})
				]
			})
		);

		expect(result.overdueAmountCents).toBe(0);
		expect(result.daysOverdue).toBe(0);
	});
});

describe('due soon', () => {
	it('fires on the seventh day but not the eighth', () => {
		const within = calculateCollection(input({ schedules: [schedule({ dueDate: '2026-08-08' })] }));
		expect(within.urgency).toBe('DUE_SOON');
		expect(within.daysUntilNextDue).toBe(7);

		const beyond = calculateCollection(input({ schedules: [schedule({ dueDate: '2026-08-09' })] }));
		expect(beyond.urgency).toBe('NONE');
	});

	it('reports the shortfall on the next entry, not its full amount', () => {
		const result = calculateCollection(
			input({
				payments: [payment({ paymentDate: '2026-07-01', amountCents: 400_000 })],
				schedules: [schedule({ dueDate: '2026-08-05', expectedAmountCents: 1_000_000 })]
			})
		);
		expect(result.nextDueAmountCents).toBe(600_000);
	});
});

describe('stale — the case with no schedule at all', () => {
	it('nags once a paid project goes quiet past the threshold', () => {
		const result = calculateCollection(
			input({ payments: [payment({ paymentDate: '2026-06-20' })], schedules: [] })
		);
		expect(result.daysSinceLastPayment).toBe(42);
		expect(result.urgency).toBe('STALE');
	});

	it('stays quiet when the last payment is recent', () => {
		const result = calculateCollection(
			input({ payments: [payment({ paymentDate: '2026-07-20' })], schedules: [] })
		);
		expect(result.urgency).toBe('NONE');
	});

	it('nags an unpaid project once it is old enough', () => {
		const result = calculateCollection(input({ schedules: [], startDate: '2026-06-01' }));
		expect(result.urgency).toBe('STALE');

		const young = calculateCollection(input({ schedules: [], startDate: '2026-07-20' }));
		expect(young.urgency).toBe('NONE');
	});

	it('never fires when nothing is owed', () => {
		const result = calculateCollection(
			input({
				payments: [payment({ paymentDate: '2026-01-01' })],
				schedules: [],
				outstandingCents: 0
			})
		);
		expect(result.urgency).toBe('NONE');
	});

	it('does not fire when a schedule exists — that path owns the signal', () => {
		const result = calculateCollection(
			input({
				payments: [payment({ paymentDate: '2026-01-01' })],
				schedules: [schedule({ dueDate: '2026-12-01' })]
			})
		);
		expect(result.urgency).toBe('NONE');
	});
});

describe('collectionNote', () => {
	it('phrases each urgency and stays silent when there is nothing to say', () => {
		const overdue = calculateCollection(
			input({ schedules: [schedule({ dueDate: '2026-07-31' })] })
		);
		expect(collectionNote(overdue)).toBe('1 day overdue');

		const soon = calculateCollection(input({ schedules: [schedule({ dueDate: '2026-08-03' })] }));
		expect(collectionNote(soon)).toBe('Due in 2 days');

		const stale = calculateCollection(
			input({ payments: [payment({ paymentDate: '2026-06-20' })], schedules: [] })
		);
		expect(collectionNote(stale)).toBe('Last paid 42 days ago');

		const quiet = calculateCollection(input({ schedules: [], outstandingCents: 0 }));
		expect(collectionNote(quiet)).toBeNull();
	});
});
