import { z } from 'zod';
import { PAYMENT_METHODS, PAYMENT_TYPES } from '$lib/types';
import { moneyCents, optionalText, requiredDate } from './common';

/** Form checkboxes arrive as `on` (or nothing at all). */
export const checkbox = () =>
	z
		.string()
		.optional()
		.transform((v) => v === 'on' || v === 'true' || v === '1');

export const paymentFormSchema = z.object({
	paymentDate: requiredDate('Payment date'),
	amount: moneyCents('Payment amount', {
		min: 1,
		minMessage: 'Payment amount must be greater than ₱0.'
	}),
	method: z.enum(PAYMENT_METHODS, { error: 'Select a valid payment method.' }),
	type: z.enum(PAYMENT_TYPES, { error: 'Select a valid payment type.' }),
	reference: optionalText(120, 'Reference'),
	description: optionalText(500, 'Description'),
	payerName: optionalText(200, 'Payer name'),
	notes: optionalText(2000, 'Notes'),
	visiblePublicly: checkbox(),
	showPayer: checkbox(),
	showReference: checkbox(),
	showProof: checkbox()
});

export type PaymentFormValues = z.output<typeof paymentFormSchema>;

export const paymentFilterSchema = z.object({
	q: z.string().trim().max(200).optional(),
	projectId: z.string().trim().uuid().optional().or(z.literal('')),
	method: z.enum(PAYMENT_METHODS).optional().or(z.literal('')),
	type: z.enum(PAYMENT_TYPES).optional().or(z.literal('')),
	from: z.string().trim().optional(),
	to: z.string().trim().optional(),
	min: z.string().trim().optional(),
	max: z.string().trim().optional()
});
