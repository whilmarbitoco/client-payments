import { z } from 'zod';
import { parseMoneyToCents, parsePercentToBps } from '$lib/utils/money';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** True when the value is a real calendar date in `YYYY-MM-DD` form. */
export function isValidDate(value: string): boolean {
	if (!DATE_PATTERN.test(value)) return false;
	const ms = Date.parse(`${value}T00:00:00Z`);
	if (Number.isNaN(ms)) return false;
	return new Date(ms).toISOString().slice(0, 10) === value;
}

export function requiredText(max: number, label: string) {
	return z
		.string({ error: `${label} is required.` })
		.trim()
		.min(1, `${label} is required.`)
		.max(max, `${label} is too long.`);
}

/** Optional free text; empty strings collapse to null. */
export function optionalText(max: number, label: string) {
	return z
		.string()
		.trim()
		.max(max, `${label} is too long.`)
		.optional()
		.or(z.literal(''))
		.transform((v) => v || null);
}

/** Optional `YYYY-MM-DD` date; empty strings collapse to null. */
export function optionalDate(label: string) {
	return z
		.string()
		.trim()
		.optional()
		.transform((v) => v || null)
		.refine((v) => v === null || isValidDate(v), `${label} must be a valid date.`);
}

export function requiredDate(label: string) {
	return z
		.string({ error: `${label} is required.` })
		.trim()
		.min(1, `${label} is required.`)
		.refine((v) => isValidDate(v), `${label} must be a valid date.`);
}

interface MoneyOptions {
	min?: number;
	max?: number;
	required?: boolean;
	minMessage?: string;
}

/**
 * Parses a user-supplied peso amount into integer centavos. Money never round
 * trips through floats, and the browser never supplies a computed total.
 */
export function moneyCents(label: string, options: MoneyOptions = {}) {
	const { min = 0, max = 100_000_000_000, required = true, minMessage } = options;
	return z
		.string()
		.trim()
		.optional()
		.transform((value, ctx) => {
			if (!value) {
				if (!required) return 0;
				ctx.addIssue({ code: 'custom', message: `${label} is required.` });
				return z.NEVER;
			}
			const cents = parseMoneyToCents(value);
			if (cents === null) {
				ctx.addIssue({ code: 'custom', message: `${label} must be a valid amount.` });
				return z.NEVER;
			}
			if (cents < min) {
				ctx.addIssue({
					code: 'custom',
					message: minMessage ?? `${label} must be at least ${min / 100}.`
				});
				return z.NEVER;
			}
			if (cents > max) {
				ctx.addIssue({ code: 'custom', message: `${label} is too large.` });
				return z.NEVER;
			}
			return cents;
		});
}

/** Parses a percentage into basis points, bounded to a sensible 0–100%. */
export function percentBps(label: string, options: { min?: number; max?: number } = {}) {
	const { min = 0, max = 10_000 } = options;
	return z
		.string()
		.trim()
		.optional()
		.transform((value, ctx) => {
			if (!value) {
				ctx.addIssue({ code: 'custom', message: `${label} is required.` });
				return z.NEVER;
			}
			const bps = parsePercentToBps(value);
			if (bps === null) {
				ctx.addIssue({ code: 'custom', message: `${label} must be a valid percentage.` });
				return z.NEVER;
			}
			if (bps < min || bps > max) {
				ctx.addIssue({
					code: 'custom',
					message: `${label} must be between ${min / 100}% and ${max / 100}%.`
				});
				return z.NEVER;
			}
			return bps;
		});
}

export function positiveInt(label: string, options: { min?: number; max?: number } = {}) {
	const { min = 1, max = 1_000_000 } = options;
	return z
		.string()
		.trim()
		.optional()
		.transform((value, ctx) => {
			const parsed = Number(value ?? '');
			if (!value || !Number.isFinite(parsed) || !Number.isInteger(parsed)) {
				ctx.addIssue({ code: 'custom', message: `${label} must be a whole number.` });
				return z.NEVER;
			}
			if (parsed < min || parsed > max) {
				ctx.addIssue({ code: 'custom', message: `${label} must be between ${min} and ${max}.` });
				return z.NEVER;
			}
			return parsed;
		});
}

export function uuid(label: string) {
	return z.string().trim().uuid(`${label} is invalid.`);
}

/** Flattens a Zod error into `{ field: message }` for form rendering. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
	const result: Record<string, string> = {};
	for (const issue of error.issues) {
		const key = issue.path.join('.') || '_';
		if (!result[key]) result[key] = issue.message;
	}
	return result;
}

/** First error message, for toast/inline summaries. */
export function firstError(error: z.ZodError): string {
	return error.issues[0]?.message ?? 'Please check the highlighted fields.';
}
