import { listAccounts } from '$lib/server/admin';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const search = event.url.searchParams.get('q')?.trim() ?? '';
	const statusParam = event.url.searchParams.get('status') ?? '';
	const status = statusParam === 'active' || statusParam === 'suspended' ? statusParam : undefined;

	const accounts = await listAccounts({ search, status });
	return {
		accounts,
		filters: { q: search, status: status ?? '' },
		timeZone: event.locals.timeZone
	};
};
