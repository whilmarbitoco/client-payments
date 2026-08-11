import { z } from 'zod';
import { optionalEmail, optionalText, requiredText } from './common';

export const clientFormSchema = z.object({
	name: requiredText(200, 'Name'),
	company: optionalText(200, 'Company'),
	email: optionalEmail(200, 'Email'),
	phone: optionalText(50, 'Phone'),
	address: optionalText(500, 'Address'),
	notes: optionalText(2000, 'Notes')
});

export type ClientFormInput = z.input<typeof clientFormSchema>;
export type ClientFormValues = z.output<typeof clientFormSchema>;
