import { listClients } from '$lib/server/clients';
import { requireUser } from '$lib/server/auth-helpers';
import type { Actions, PageServerLoad } from './$types';
import type { ClientStatus } from '$lib/types';

export const load: PageServerLoad = async (event) => {
	const user = requireUser(event);
	const search = event.url.searchParams.get('q')?.trim() ?? '';
	const statusParam = event.url.searchParams.get('status') ?? '';
	const status: ClientStatus | undefined =
		statusParam === 'ACTIVE' || statusParam === 'ARCHIVED' ? statusParam : undefined;

	const clients = await listClients(user.id, { search, status });
	return { clients, filters: { q: search, status: status ?? '' } };
};

export const actions: Actions = {};
