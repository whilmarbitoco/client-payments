import { z } from 'zod';

export const clientFormSchema = z.object({
	name: z
		.string({ error: 'Name is required.' })
		.trim()
		.min(1, 'Name is required.')
		.max(200, 'Name is too long.'),
	company: z
		.string()
		.trim()
		.max(200, 'Company is too long.')
		.optional()
		.or(z.literal(''))
		.transform((v) => v || null),
	email: z
		.string()
		.trim()
		.max(200, 'Email is too long.')
		.email('Enter a valid email address.')
		.optional()
		.or(z.literal(''))
		.transform((v) => v || null),
	phone: z
		.string()
		.trim()
		.max(50, 'Phone is too long.')
		.optional()
		.or(z.literal(''))
		.transform((v) => v || null),
	address: z
		.string()
		.trim()
		.max(500, 'Address is too long.')
		.optional()
		.or(z.literal(''))
		.transform((v) => v || null),
	notes: z
		.string()
		.trim()
		.max(2000, 'Notes are too long.')
		.optional()
		.or(z.literal(''))
		.transform((v) => v || null)
});

export type ClientFormInput = z.input<typeof clientFormSchema>;
export type ClientFormValues = z.output<typeof clientFormSchema>;
