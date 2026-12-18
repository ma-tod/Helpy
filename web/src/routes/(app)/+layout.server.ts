import { createApi } from '#lib/server/api/client.js';
import { PARENT_ROLES } from '#lib/server/guard.js';
import { countForwardedOffers } from '#lib/server/offers.js';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ fetch, locals, url }) => {
	// hooks.server.ts only lets logged-in accounts with accepted terms in here.
	const account = locals.account!;
	// Read the path so the counts are fresh after every navigation, not only after form actions.
	void url.pathname;
	const counts: Record<string, number> = {};
	if (PARENT_ROLES.includes(account.privileges)) {
		counts['/offers'] = await countForwardedOffers(createApi(fetch, locals.token));
	}
	return { account: { name: account.name, privileges: account.privileges }, counts };
};
