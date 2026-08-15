import { getAppSettings } from '$lib/server/settings';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async () => {
	// Both pages in this group need it: signup renders the closed notice, login
	// drops its "Create one" link. The actual rule is enforced server-side in
	// $lib/server/auth — this only decides what the pages offer.
	const { signupsEnabled } = await getAppSettings();
	return { signupsEnabled };
};
