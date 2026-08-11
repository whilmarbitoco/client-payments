import { describe, expect, it } from 'vitest';
import {
	ADJUSTMENT_FIELDS,
	ADJUSTMENT_IGNORED_FIELDS,
	ITEM_FIELDS,
	ITEM_IGNORED_FIELDS,
	MILESTONE_FIELDS,
	MILESTONE_IGNORED_FIELDS,
	adjustmentSchema,
	itemSchema,
	milestoneSchema,
	projectFormSchema,
	scheduleSchema
} from '../src/lib/validation/projects';
import { clientFormSchema } from '../src/lib/validation/clients';
import { MAX_MONEY_CENTS } from '../src/lib/validation/common';
import { paymentFormSchema } from '../src/lib/validation/payments';
import { formRows } from '../src/lib/validation/forms';

const CLIENT_ID = '3f8b6a1e-2c4d-4f7a-9b8e-1d2c3b4a5f60';

const projectInput = (overrides: Record<string, string> = {}) => ({
	clientId: CLIENT_ID,
	name: 'Website Development',
	description: '',
	notes: '',
	startDate: '2026-07-01',
	agreedDeliveryDate: '2026-08-01',
	actualCompletionDate: '',
	status: 'ACTIVE',
	...overrides
});

describe('projectFormSchema', () => {
	it('accepts a valid project and nulls out empty optional text', () => {
		const result = projectFormSchema.safeParse(projectInput());
		expect(result.success).toBe(true);
		if (!result.success) return;
		expect(result.data.description).toBeNull();
		expect(result.data.notes).toBeNull();
		expect(result.data.actualCompletionDate).toBeNull();
	});

	it('rejects a delivery date before the start date', () => {
		const result = projectFormSchema.safeParse(projectInput({ agreedDeliveryDate: '2026-06-01' }));
		expect(result.success).toBe(false);
		if (result.success) return;
		expect(result.error.issues[0].message).toMatch(/before the start date/i);
	});

	it('rejects a missing name and a non-uuid client', () => {
		expect(projectFormSchema.safeParse(projectInput({ name: '  ' })).success).toBe(false);
		expect(projectFormSchema.safeParse(projectInput({ clientId: '1' })).success).toBe(false);
	});

	it('rejects a calendar date that does not exist', () => {
		expect(projectFormSchema.safeParse(projectInput({ startDate: '2026-02-30' })).success).toBe(
			false
		);
	});
});

describe('itemSchema', () => {
	it('parses peso input into centavos', () => {
		const result = itemSchema.safeParse({
			name: 'App development',
			description: '',
			quantity: '2',
			unitPrice: '₱30,000.50'
		});
		expect(result.success).toBe(true);
		if (!result.success) return;
		expect(result.data.unitPrice).toBe(3_000_050);
		expect(result.data.quantity).toBe(2);
	});

	it('rejects a fractional quantity', () => {
		const result = itemSchema.safeParse({
			name: 'Hosting',
			description: '',
			quantity: '1.5',
			unitPrice: '1000'
		});
		expect(result.success).toBe(false);
	});

	it('rejects an amount larger than the money column can hold', () => {
		const result = itemSchema.safeParse({
			name: 'Oversized',
			description: '',
			quantity: '1',
			unitPrice: '30000000'
		});
		expect(result.success).toBe(false);
	});

	it('rejects a quantity x unit price product that overflows the column', () => {
		const result = itemSchema.safeParse({
			name: 'Oversized product',
			description: '',
			quantity: '1000',
			unitPrice: '30000'
		});
		expect(result.success).toBe(false);
		if (result.success) return;
		expect(result.error.issues[0].message).toMatch(/at most/i);
	});

	it('accepts an amount right at the column ceiling', () => {
		const result = itemSchema.safeParse({
			name: 'At the ceiling',
			description: '',
			quantity: '1',
			unitPrice: String(MAX_MONEY_CENTS / 100)
		});
		expect(result.success).toBe(true);
	});

	it('defaults a blank unit price to zero', () => {
		const result = itemSchema.safeParse({
			name: 'Included item',
			description: '',
			quantity: '1',
			unitPrice: ''
		});
		expect(result.success).toBe(true);
		if (!result.success) return;
		expect(result.data.unitPrice).toBe(0);
	});
});

describe('adjustmentSchema', () => {
	it('stores a percentage as basis points and leaves the fixed amount null', () => {
		const result = adjustmentSchema.safeParse({
			label: 'Rush fee',
			type: 'RUSH_FEE',
			calcType: 'PERCENTAGE',
			value: '2'
		});
		expect(result.success).toBe(true);
		if (!result.success) return;
		expect(result.data.valueBps).toBe(200);
		expect(result.data.amountCents).toBeNull();
	});

	it('stores a fixed amount as centavos and leaves the percentage null', () => {
		const result = adjustmentSchema.safeParse({
			label: 'Discount',
			type: 'DISCOUNT',
			calcType: 'FIXED',
			value: '4500'
		});
		expect(result.success).toBe(true);
		if (!result.success) return;
		expect(result.data.amountCents).toBe(450_000);
		expect(result.data.valueBps).toBeNull();
	});

	it('rejects a percentage outside sensible bounds', () => {
		const result = adjustmentSchema.safeParse({
			label: 'Impossible discount',
			type: 'DISCOUNT',
			calcType: 'PERCENTAGE',
			value: '150'
		});
		expect(result.success).toBe(false);
	});
});

describe('paymentFormSchema', () => {
	const base = {
		paymentDate: '2026-07-26',
		amount: '25,000',
		method: 'GCASH',
		type: 'DOWN_PAYMENT'
	};

	it('parses an amount and defaults every visibility flag to false', () => {
		const result = paymentFormSchema.safeParse(base);
		expect(result.success).toBe(true);
		if (!result.success) return;
		expect(result.data.amount).toBe(2_500_000);
		expect(result.data.visiblePublicly).toBe(false);
		expect(result.data.showPayer).toBe(false);
		expect(result.data.showReference).toBe(false);
		expect(result.data.showProof).toBe(false);
	});

	it('reads checked boxes as true', () => {
		const result = paymentFormSchema.safeParse({
			...base,
			visiblePublicly: 'on',
			showReference: 'on'
		});
		expect(result.success).toBe(true);
		if (!result.success) return;
		expect(result.data.visiblePublicly).toBe(true);
		expect(result.data.showReference).toBe(true);
		expect(result.data.showPayer).toBe(false);
	});

	it('rejects a zero or negative amount', () => {
		const zero = paymentFormSchema.safeParse({ ...base, amount: '0' });
		expect(zero.success).toBe(false);
		if (!zero.success) {
			expect(zero.error.issues[0].message).toMatch(/greater than ₱0/);
		}
		expect(paymentFormSchema.safeParse({ ...base, amount: '-100' }).success).toBe(false);
	});

	it('rejects an unsupported payment method', () => {
		expect(paymentFormSchema.safeParse({ ...base, method: 'CRYPTO' }).success).toBe(false);
	});

	it('requires a valid payment date', () => {
		expect(paymentFormSchema.safeParse({ ...base, paymentDate: '' }).success).toBe(false);
		expect(paymentFormSchema.safeParse({ ...base, paymentDate: '26-07-2026' }).success).toBe(false);
	});
});

describe('scheduleSchema and milestoneSchema', () => {
	it('accepts a schedule entry with a blank amount', () => {
		const result = scheduleSchema.safeParse({
			name: 'Final payment',
			description: '',
			expectedAmount: '',
			dueDate: '2026-08-15'
		});
		expect(result.success).toBe(true);
		if (!result.success) return;
		expect(result.data.expectedAmount).toBe(0);
	});

	it('rejects a milestone due before it starts', () => {
		const result = milestoneSchema.safeParse({
			name: 'Development',
			description: '',
			startDate: '2026-08-10',
			dueDate: '2026-08-01',
			status: 'PENDING'
		});
		expect(result.success).toBe(false);
	});
});

describe('formRows', () => {
	it('zips repeated fields into rows and drops fully blank ones', () => {
		const data = new FormData();
		data.append('itemName', 'App development');
		data.append('itemUnitPrice', '30000');
		data.append('itemName', '');
		data.append('itemUnitPrice', '');
		data.append('itemName', 'Hosting');
		data.append('itemUnitPrice', '10000');

		const rows = formRows(data, { name: 'itemName', unitPrice: 'itemUnitPrice' });
		expect(rows).toEqual([
			{ name: 'App development', unitPrice: '30000' },
			{ name: 'Hosting', unitPrice: '10000' }
		]);
	});

	it('pads short columns so misaligned inputs cannot shift a row', () => {
		const data = new FormData();
		data.append('a', 'one');
		data.append('a', 'two');
		data.append('b', 'only');

		expect(formRows(data, { a: 'a', b: 'b' })).toEqual([
			{ a: 'one', b: 'only' },
			{ a: 'two', b: '' }
		]);
	});
});

describe('clientFormSchema', () => {
	it('accepts a client with only a name', () => {
		const result = clientFormSchema.safeParse({ name: 'Maria Santos' });
		expect(result.success).toBe(true);
		if (!result.success) return;
		expect(result.data.company).toBeNull();
		expect(result.data.email).toBeNull();
	});

	it('tolerates null values for optional fields', () => {
		const result = clientFormSchema.safeParse({
			name: 'Maria Santos',
			company: null,
			email: null,
			phone: null,
			address: null,
			notes: null
		});
		expect(result.success).toBe(true);
		if (!result.success) return;
		expect(result.data.phone).toBeNull();
	});

	it('rejects a malformed email with a message that names the problem', () => {
		const result = clientFormSchema.safeParse({ name: 'Maria', email: 'not-an-email' });
		expect(result.success).toBe(false);
		if (result.success) return;
		expect(result.error.issues[0].message).toMatch(/valid email address/i);
	});

	it('accepts a blank email', () => {
		const result = clientFormSchema.safeParse({ name: 'Maria', email: '' });
		expect(result.success).toBe(true);
		if (!result.success) return;
		expect(result.data.email).toBeNull();
	});
});

describe('formRows with always-populated controls', () => {
	it('drops the untouched line-item row the project form ships with', () => {
		const data = new FormData();
		data.append('itemName', '');
		data.append('itemDescription', '');
		data.append('itemQuantity', '1');
		data.append('itemUnitPrice', '');

		expect(formRows(data, ITEM_FIELDS, { ignore: ITEM_IGNORED_FIELDS })).toEqual([]);
	});

	it('still keeps a row the user partly filled in', () => {
		const data = new FormData();
		data.append('itemName', '');
		data.append('itemDescription', '');
		data.append('itemQuantity', '1');
		data.append('itemUnitPrice', '5000');

		const rows = formRows(data, ITEM_FIELDS, { ignore: ITEM_IGNORED_FIELDS });
		expect(rows).toHaveLength(1);
		expect(itemSchema.safeParse(rows[0]).success).toBe(false);
	});

	it('drops blank adjustment and milestone rows whose selects still submit', () => {
		const data = new FormData();
		data.append('adjustmentLabel', '');
		data.append('adjustmentType', 'DISCOUNT');
		data.append('adjustmentCalcType', 'PERCENTAGE');
		data.append('adjustmentValue', '');
		data.append('milestoneName', '');
		data.append('milestoneDescription', '');
		data.append('milestoneStartDate', '');
		data.append('milestoneDueDate', '');
		data.append('milestoneStatus', 'PENDING');

		expect(formRows(data, ADJUSTMENT_FIELDS, { ignore: ADJUSTMENT_IGNORED_FIELDS })).toEqual([]);
		expect(formRows(data, MILESTONE_FIELDS, { ignore: MILESTONE_IGNORED_FIELDS })).toEqual([]);
	});
});
