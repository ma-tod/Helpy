import { createApi } from '#lib/server/api/client.js';
import { PARENT_ROLES } from '#lib/server/auth/guard.js';
import { countForwardedOffers } from '#lib/offers/forwarded.server.js';
import { requestState } from '#lib/requests/request-list.js';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ fetch, locals, url }) => {
	// hooks.server.ts only lets logged-in accounts with accepted terms in here.
	const account = locals.account!;
	// Read the path so the counts are fresh after every navigation, not only after form actions.
	void url.pathname;
	const counts: Record<string, number> = {};
	const api = createApi(fetch, locals.token);
	if (PARENT_ROLES.includes(account.privileges)) {
		counts['/offers'] = await countForwardedOffers(api);
	}
	if (account.privileges === 'admin') {
		const [{ data }, requests, offers, reports] = await Promise.all([
			api.GET('/api/v1/accounts', { params: { query: { approval_status: 'pending' } } }),
			api.GET('/api/v1/requests'),
			api.GET('/api/v1/offers', { params: { query: { status: 'pending' } } }),
			api.GET('/api/v1/partnership-drafts', { params: { query: { status: 'pending' } } })
		]);
		const tutors = data?.accounts.filter((a) => a.privileges === 'member').length ?? 0;
		counts['/admin/tutors'] = tutors;
		counts['/admin/accounts'] = (data?.accounts.length ?? 0) - tutors;
		counts['/admin/requests'] =
			requests.data?.requests.filter((r) => requestState(r) === 'hidden').length ?? 0;
		counts['/admin/offers'] = offers.data?.offers.length ?? 0;
		counts['/admin/reports'] = reports.data?.drafts.length ?? 0;
	}
	return { account: { name: account.name, privileges: account.privileges }, counts };
};
