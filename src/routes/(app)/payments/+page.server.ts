import { listPayments } from '$lib/server/payments';
import { listProjectOptions } from '$lib/server/projects';
import { requireUser } from '$lib/server/auth-helpers';
import { PAYMENT_METHODS, PAYMENT_TYPES, type PaymentMethod, type PaymentType } from '$lib/types';
import type { PageServerLoad } from './$types';

function pick<T extends readonly string[]>(values: T, raw: string | null): T[number] | undefined {
	return raw && (values as readonly string[]).includes(raw) ? (raw as T[number]) : undefined;
}

export const load: PageServerLoad = async (event) => {
	const user = requireUser(event);
	const params = event.url.searchParams;

	const filters = {
		search: params.get('q')?.trim() || undefined,
		projectId: params.get('project') || undefined,
		method: pick(PAYMENT_METHODS, params.get('method')) as PaymentMethod | undefined,
		type: pick(PAYMENT_TYPES, params.get('type')) as PaymentType | undefined,
		from: params.get('from') || undefined,
		to: params.get('to') || undefined,
		minAmount: params.get('min') || undefined,
		maxAmount: params.get('max') || undefined,
		page: Number(params.get('page')) || 1
	};

	const [result, projects] = await Promise.all([
		listPayments(user.id, filters),
		listProjectOptions(user.id)
	]);

	return {
		...result,
		projects,
		filters: {
			q: filters.search ?? '',
			project: filters.projectId ?? '',
			method: filters.method ?? '',
			type: filters.type ?? '',
			from: filters.from ?? '',
			to: filters.to ?? '',
			min: filters.minAmount ?? '',
			max: filters.maxAmount ?? ''
		}
	};
};
