import { describe, expect, it } from 'vitest';
import { calculateProjectProgress } from '../src/lib/server/progress';

const milestone = (status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'SKIPPED') => ({ status });

describe('calculateProjectProgress', () => {
	it('returns null when there are no milestones', () => {
		expect(calculateProjectProgress([]).percent).toBeNull();
	});

	it('returns 0 when nothing is completed', () => {
		expect(calculateProjectProgress([milestone('PENDING'), milestone('IN_PROGRESS')]).percent).toBe(
			0
		);
	});

	it('returns 60% when 3 of 5 are completed', () => {
		const info = calculateProjectProgress([
			milestone('COMPLETED'),
			milestone('COMPLETED'),
			milestone('COMPLETED'),
			milestone('IN_PROGRESS'),
			milestone('PENDING')
		]);
		expect(info.percent).toBe(60);
		expect(info.completed).toBe(3);
		expect(info.total).toBe(5);
	});

	it('returns 100% when all are completed', () => {
		expect(calculateProjectProgress([milestone('COMPLETED')]).percent).toBe(100);
	});
});
