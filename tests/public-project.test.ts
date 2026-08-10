import { describe, expect, it } from 'vitest';
import {
	isPubliclyAccessible,
	serializePublicProject,
	type PublicProjectInput,
	type PublicPaymentInput
} from '../src/lib/server/public-project';
import type { ProjectStatus } from '../src/lib/types';

const baseInput: PublicProjectInput = {
	project: {
		name: 'Website Development',
		description: 'Company website',
		status: 'ACTIVE',
		startDate: '2026-07-01',
		agreedDeliveryDate: '2026-08-01',
		actualCompletionDate: null,
		updatedAt: new Date('2026-07-26T10:00:00Z')
	},
	items: [{ quantity: 1, unitPriceCents: 4_500_000 }],
	adjustments: [],
	payments: [],
	milestones: [],
	activityEvents: [],
	filesByPayment: new Map(),
	today: '2026-07-10'
};

const payment = (overrides: Partial<PublicPaymentInput> = {}): PublicPaymentInput => ({
	id: 'pay1',
	paymentDate: '2026-07-26',
	amountCents: 2_500_000,
	method: 'GCASH',
	type: 'DOWN_PAYMENT',
	status: 'ACTIVE',
	reference: '2928',
	payerName: 'John Doe',
	visiblePublicly: true,
	showPayer: true,
	showReference: true,
	showProof: false,
	...overrides
});

describe('isPubliclyAccessible', () => {
	const p = (
		overrides: Partial<{
			publicEnabled: boolean;
			publicToken: string | null;
			status: ProjectStatus;
		}> = {}
	) => ({ publicEnabled: true, publicToken: 'abc123', status: 'ACTIVE' as const, ...overrides });

	it('allows a valid enabled token', () => {
		expect(isPubliclyAccessible(p())).toBe(true);
	});

	it('rejects a missing token', () => {
		expect(isPubliclyAccessible(p({ publicToken: null }))).toBe(false);
	});

	it('rejects when sharing is disabled', () => {
		expect(isPubliclyAccessible(p({ publicEnabled: false }))).toBe(false);
	});

	it('rejects DRAFT and CANCELLED projects', () => {
		expect(isPubliclyAccessible(p({ status: 'DRAFT' }))).toBe(false);
		expect(isPubliclyAccessible(p({ status: 'CANCELLED' }))).toBe(false);
	});
});

describe('serializePublicProject', () => {
	it('exposes the public financial summary', () => {
		const out = serializePublicProject(baseInput);
		expect(out.name).toBe('Website Development');
		expect(out.financials.totalCents).toBe(4_500_000);
		expect(out.progress).toBeNull();
	});

	it('includes only ACTIVE, publicly visible payments', () => {
		const out = serializePublicProject({
			...baseInput,
			payments: [
				payment({ visiblePublicly: false }),
				payment({ id: 'pay2', status: 'VOIDED' }),
				payment({ id: 'pay3' })
			]
		});
		expect(out.payments).toHaveLength(1);
		expect(out.payments[0].id).toBe('pay3');
	});

	it('hides reference and payer unless explicitly public', () => {
		const out = serializePublicProject({
			...baseInput,
			payments: [payment({ showPayer: false, showReference: false })]
		});
		expect(out.payments[0].reference).toBeNull();
		expect(out.payments[0].payerName).toBeNull();
	});

	it('only marks proof available when explicitly allowed and a file exists', () => {
		const out = serializePublicProject({
			...baseInput,
			payments: [payment({ showProof: true })],
			filesByPayment: new Map([['pay1', true]])
		});
		expect(out.payments[0].proofAvailable).toBe(true);

		const hidden = serializePublicProject({
			...baseInput,
			payments: [payment({ showProof: true })],
			filesByPayment: new Map()
		});
		expect(hidden.payments[0].proofAvailable).toBe(false);
	});

	it('never exposes INTERNAL activity events', () => {
		const out = serializePublicProject({
			...baseInput,
			activityEvents: [
				{
					eventType: 'PAYMENT_CREATED',
					description: 'Payment received',
					visibility: 'PUBLIC',
					createdAt: new Date()
				},
				{
					eventType: 'FILE_UPLOADED',
					description: 'Private note',
					visibility: 'INTERNAL',
					createdAt: new Date()
				}
			]
		});
		expect(out.timeline).toHaveLength(1);
		expect(out.timeline[0].eventType).toBe('PAYMENT_CREATED');
	});
});
