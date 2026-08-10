import { describe, expect, it } from 'vitest';
import { calculateDeliveryStatus, type DeliveryInput } from '../src/lib/server/delivery';

const project = (overrides: Partial<DeliveryInput> = {}): DeliveryInput => ({
	status: 'ACTIVE',
	startDate: '2026-07-01',
	agreedDeliveryDate: '2026-07-20',
	actualCompletionDate: null,
	...overrides
});

describe('calculateDeliveryStatus', () => {
	it('is ON_TRACK before the delivery date', () => {
		const info = calculateDeliveryStatus(project(), '2026-07-10');
		expect(info.status).toBe('ON_TRACK');
		expect(info.daysRemaining).toBe(10);
		expect(info.daysAhead).toBe(10);
	});

	it('is DUE_TODAY on the delivery date', () => {
		const info = calculateDeliveryStatus(project(), '2026-07-20');
		expect(info.status).toBe('DUE_TODAY');
		expect(info.daysRemaining).toBe(0);
	});

	it('is OVERDUE after the delivery date', () => {
		const info = calculateDeliveryStatus(project(), '2026-07-25');
		expect(info.status).toBe('OVERDUE');
		expect(info.daysOverdue).toBe(5);
		expect(info.daysRemaining).toBe(-5);
	});

	it('is COMPLETED_EARLY when completed before the delivery date', () => {
		const info = calculateDeliveryStatus(
			project({ actualCompletionDate: '2026-07-15' }),
			'2026-07-18'
		);
		expect(info.status).toBe('COMPLETED_EARLY');
	});

	it('is COMPLETED_ON_TIME when completed on the delivery date', () => {
		const info = calculateDeliveryStatus(
			project({ actualCompletionDate: '2026-07-20' }),
			'2026-07-30'
		);
		expect(info.status).toBe('COMPLETED_ON_TIME');
	});

	it('is COMPLETED_LATE when completed after the delivery date', () => {
		const info = calculateDeliveryStatus(
			project({ actualCompletionDate: '2026-07-25' }),
			'2026-08-01'
		);
		expect(info.status).toBe('COMPLETED_LATE');
	});

	it('treats a COMPLETED project without a completion date as completed', () => {
		const info = calculateDeliveryStatus(
			project({ status: 'COMPLETED', actualCompletionDate: null }),
			'2026-07-25'
		);
		expect(info.status).toBe('COMPLETED_LATE');
	});

	it('returns null status when no delivery date is set', () => {
		const info = calculateDeliveryStatus(project({ agreedDeliveryDate: null }), '2026-07-10');
		expect(info.status).toBeNull();
		expect(info.durationDays).toBeNull();
	});

	it('returns null status for cancelled projects', () => {
		const info = calculateDeliveryStatus(project({ status: 'CANCELLED' }), '2026-07-10');
		expect(info.status).toBeNull();
	});

	it('computes duration and elapsed days', () => {
		const info = calculateDeliveryStatus(project(), '2026-07-10');
		expect(info.durationDays).toBe(19); // Jul 1 -> Jul 20
		expect(info.elapsedDays).toBe(9); // Jul 1 -> Jul 10
	});
});
