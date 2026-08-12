import { z } from 'zod';
import {
	ADJUSTMENT_CALC_TYPES,
	ADJUSTMENT_TYPES,
	MILESTONE_STATUSES,
	PROJECT_STATUSES
} from '$lib/types';
import {
	MAX_MONEY_CENTS,
	moneyCents,
	optionalDate,
	optionalText,
	percentBps,
	positiveInt,
	requiredText,
	uuid
} from './common';
import { formatMoney } from '$lib/utils/money';

export const projectFormSchema = z
	.object({
		clientId: uuid('Client'),
		name: requiredText(200, 'Project name'),
		description: optionalText(2000, 'Description'),
		startDate: optionalDate('Start date'),
		agreedDeliveryDate: optionalDate('Delivery date'),
		actualCompletionDate: optionalDate('Completion date'),
		status: z.enum(PROJECT_STATUSES, { error: 'Select a valid project status.' })
	})
	.refine((v) => !v.startDate || !v.agreedDeliveryDate || v.agreedDeliveryDate >= v.startDate, {
		message: 'Delivery date cannot be before the start date.',
		path: ['agreedDeliveryDate']
	})
	.refine((v) => !v.startDate || !v.actualCompletionDate || v.actualCompletionDate >= v.startDate, {
		message: 'Completion date cannot be before the start date.',
		path: ['actualCompletionDate']
	});

export type ProjectFormValues = z.output<typeof projectFormSchema>;

export const itemSchema = z
	.object({
		name: requiredText(200, 'Item name'),
		description: optionalText(500, 'Item description'),
		quantity: positiveInt('Quantity'),
		unitPrice: moneyCents('Unit price', { required: false })
	})
	// `total_cents` is a Postgres integer, so the product has to fit too — each
	// side being in range is not enough.
	.refine((v) => v.quantity * v.unitPrice <= MAX_MONEY_CENTS, {
		message: `Quantity x unit price must be at most ${formatMoney(MAX_MONEY_CENTS)}.`,
		path: ['unitPrice']
	});

export type ItemValues = z.output<typeof itemSchema>;

/**
 * An adjustment carries either a percentage (basis points) or a fixed amount,
 * never both, so the financial layer cannot read a stale field.
 */
export const adjustmentSchema = z
	.object({
		label: requiredText(120, 'Adjustment label'),
		type: z.enum(ADJUSTMENT_TYPES, { error: 'Select a valid adjustment type.' }),
		calcType: z.enum(ADJUSTMENT_CALC_TYPES, { error: 'Select a valid calculation type.' }),
		value: z.string().trim().optional()
	})
	.transform((v, ctx) => {
		if (v.calcType === 'PERCENTAGE') {
			const parsed = percentBps(`${v.label} percentage`).safeParse(v.value);
			if (!parsed.success) {
				ctx.addIssue({ code: 'custom', message: parsed.error.issues[0].message });
				return z.NEVER;
			}
			return {
				label: v.label,
				type: v.type,
				calcType: v.calcType,
				valueBps: parsed.data,
				amountCents: null
			};
		}
		const parsed = moneyCents(`${v.label} amount`, { min: 0 }).safeParse(v.value);
		if (!parsed.success) {
			ctx.addIssue({ code: 'custom', message: parsed.error.issues[0].message });
			return z.NEVER;
		}
		return {
			label: v.label,
			type: v.type,
			calcType: v.calcType,
			valueBps: null,
			amountCents: parsed.data
		};
	});

export type AdjustmentValues = z.output<typeof adjustmentSchema>;

export const milestoneSchema = z
	.object({
		name: requiredText(200, 'Milestone name'),
		description: optionalText(1000, 'Milestone description'),
		startDate: optionalDate('Milestone start date'),
		dueDate: optionalDate('Milestone due date'),
		status: z
			.enum(MILESTONE_STATUSES, { error: 'Select a valid milestone status.' })
			.default('PENDING')
	})
	.refine((v) => !v.startDate || !v.dueDate || v.dueDate >= v.startDate, {
		message: 'Milestone due date cannot be before its start date.',
		path: ['dueDate']
	});

export type MilestoneValues = z.output<typeof milestoneSchema>;

export const scheduleSchema = z.object({
	name: requiredText(200, 'Schedule name'),
	description: optionalText(500, 'Schedule description'),
	expectedAmount: moneyCents('Expected amount', { required: false }),
	dueDate: optionalDate('Due date')
});

export type ScheduleValues = z.output<typeof scheduleSchema>;

/** The full new-project payload: header plus every optional line collection. */
export const projectCreateSchema = z.object({
	project: projectFormSchema,
	items: z.array(itemSchema).max(100, 'Too many line items.'),
	adjustments: z.array(adjustmentSchema).max(50, 'Too many adjustments.'),
	milestones: z.array(milestoneSchema).max(100, 'Too many milestones.'),
	schedules: z.array(scheduleSchema).max(50, 'Too many schedule entries.')
});

export type ProjectCreateValues = z.output<typeof projectCreateSchema>;

export const ITEM_FIELDS = {
	name: 'itemName',
	description: 'itemDescription',
	quantity: 'itemQuantity',
	unitPrice: 'itemUnitPrice'
} as const;

/**
 * Fields the project form always submits for every row (selects and the
 * pre-filled quantity). They never make an otherwise-empty row significant.
 */
export const ITEM_IGNORED_FIELDS = ['quantity'] as const;

export const ADJUSTMENT_FIELDS = {
	label: 'adjustmentLabel',
	type: 'adjustmentType',
	calcType: 'adjustmentCalcType',
	value: 'adjustmentValue'
} as const;

export const ADJUSTMENT_IGNORED_FIELDS = ['type', 'calcType'] as const;

export const MILESTONE_FIELDS = {
	name: 'milestoneName',
	description: 'milestoneDescription',
	startDate: 'milestoneStartDate',
	dueDate: 'milestoneDueDate',
	status: 'milestoneStatus'
} as const;

export const MILESTONE_IGNORED_FIELDS = ['status'] as const;

export const SCHEDULE_FIELDS = {
	name: 'scheduleName',
	description: 'scheduleDescription',
	expectedAmount: 'scheduleAmount',
	dueDate: 'scheduleDueDate'
} as const;

/** A single internal note. Notes are their own records, not a project field. */
export const noteFormSchema = z.object({
	body: requiredText(5000, 'Note')
});

export type NoteValues = z.output<typeof noteFormSchema>;
