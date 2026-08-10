import { describe, expect, it } from 'vitest';
import {
	allocatePaymentsToSchedules,
	calculateScheduleStatus,
	calculateScheduleStatuses,
	type ScheduleLike
} from '../src/lib/server/schedule';

const s1: ScheduleLike = {
	id: 's1',
	expectedAmountCents: 2_000_000,
	dueDate: '2026-07-10',
	sortOrder: 0,
	cancelledAt: null
};
const s2: ScheduleLike = {
	id: 's2',
	expectedAmountCents: 1_000_000,
	dueDate: '2026-07-30',
	sortOrder: 0,
	cancelledAt: null
};
const s3: ScheduleLike = {
	id: 's3',
	expectedAmountCents: 1_140_000,
	dueDate: '2026-08-15',
	sortOrder: 0,
	cancelledAt: null
};

const payment = (amountCents: number, date: string, type = 'INSTALLMENT' as const) => ({
	amountCents,
	type,
	status: 'ACTIVE' as const,
	paymentDate: date,
	createdAt: new Date(date)
});

describe('allocatePaymentsToSchedules', () => {
	it('allocates in FIFO due-date order', () => {
		const allocation = allocatePaymentsToSchedules(
			[s1, s2, s3],
			[payment(2_500_000, '2026-07-26')]
		);
		expect(allocation.get('s1')).toBe(2_000_000);
		expect(allocation.get('s2')).toBe(500_000);
		expect(allocation.get('s3')).toBe(0);
	});

	it('ignores voided payments and subtracts refunds', () => {
		const allocation = allocatePaymentsToSchedules(
			[s1],
			[
				{ ...payment(1_500_000, '2026-07-05'), status: 'VOIDED' },
				payment(1_000_000, '2026-07-08'),
				{ ...payment(300_000, '2026-07-09'), type: 'REFUND' }
			]
		);
		expect(allocation.get('s1')).toBe(700_000);
	});
});

describe('calculateScheduleStatus', () => {
	it('marks an entry PAID when fully allocated', () => {
		expect(calculateScheduleStatus(s1, 2_000_000, '2026-07-05')).toBe('PAID');
	});

	it('marks an entry PARTIALLY_PAID when partially allocated', () => {
		expect(calculateScheduleStatus(s1, 1_000_000, '2026-07-05')).toBe('PARTIALLY_PAID');
	});

	it('marks an entry PENDING before due when unallocated', () => {
		expect(calculateScheduleStatus(s1, 0, '2026-07-01')).toBe('PENDING');
	});

	it('marks an entry OVERDUE after due when unallocated', () => {
		expect(calculateScheduleStatus(s1, 0, '2026-07-20')).toBe('OVERDUE');
	});

	it('marks a cancelled entry CANCELLED', () => {
		expect(calculateScheduleStatus({ ...s1, cancelledAt: new Date() }, 0, '2026-07-20')).toBe(
			'CANCELLED'
		);
	});
});

describe('calculateScheduleStatuses', () => {
	it('derives a full set of schedule statuses', () => {
		const statuses = calculateScheduleStatuses(
			[s1, s2, s3],
			[payment(2_500_000, '2026-07-26')],
			'2026-08-20'
		);
		const map = Object.fromEntries(statuses.map((s) => [s.scheduleId, s.status]));
		expect(map.s1).toBe('PAID');
		expect(map.s2).toBe('PARTIALLY_PAID');
		expect(map.s3).toBe('OVERDUE'); // unallocated and past due date
	});
});
