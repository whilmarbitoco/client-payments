import { listClientOptions } from '$lib/server/clients';
import { listProjects } from '$lib/server/projects';
import { requireUser } from '$lib/server/auth-helpers';
import {
	DELIVERY_STATUSES,
	PAYMENT_STATUSES,
	PROJECT_STATUSES,
	type DeliveryStatus,
	type PaymentStatus,
	type ProjectStatus
} from '$lib/types';
import type { PageServerLoad } from './$types';

function pick<T extends readonly string[]>(values: T, raw: string | null): T[number] | undefined {
	return raw && (values as readonly string[]).includes(raw) ? (raw as T[number]) : undefined;
}

export const load: PageServerLoad = async (event) => {
	const user = requireUser(event);
	const params = event.url.searchParams;

	const filters = {
		search: params.get('q')?.trim() || undefined,
		clientId: params.get('client') || undefined,
		status: pick(PROJECT_STATUSES, params.get('status')) as ProjectStatus | undefined,
		deliveryStatus: pick(DELIVERY_STATUSES, params.get('delivery')) as DeliveryStatus | undefined,
		paymentStatus: pick(PAYMENT_STATUSES, params.get('payment')) as PaymentStatus | undefined,
		page: Number(params.get('page')) || 1
	};

	const [result, clients] = await Promise.all([
		listProjects(user.id, filters),
		listClientOptions(user.id)
	]);

	return {
		...result,
		clients,
		filters: {
			q: filters.search ?? '',
			client: filters.clientId ?? '',
			status: filters.status ?? '',
			delivery: filters.deliveryStatus ?? '',
			payment: filters.paymentStatus ?? ''
		}
	};
};
