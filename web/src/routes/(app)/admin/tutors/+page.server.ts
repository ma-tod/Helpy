import { countBy, toAccountRow } from '#lib/account/account-list.js';
import { ACTIVE_OFFER } from '#lib/offers/my-offer.js';
import { createApi } from '#lib/server/api/client.js';
import { loadAll, subjectLabel } from '#lib/server/api/load.js';
import type { PageServerLoad } from './$types';

/** All tutors at once: the page filters them itself (tab and search are in the address). */
export const load: PageServerLoad = async ({ fetch, locals }) => {
	const api = createApi(fetch, locals.token);
	const [{ accounts }, { partnerships }, { offers }, subjects] = await loadAll('tutors', [
		api.GET('/api/v1/accounts', { params: { query: { privileges: 'member' } } }),
		api.GET('/api/v1/partnerships', { params: { query: { status: 'active' } } }),
		api.GET('/api/v1/offers'),
		api.GET('/api/v1/subjects')
	]);
	const label = subjectLabel(subjects);
	const partnershipsOf = countBy(partnerships, (p) => p.member.id);
	const offersOf = countBy(
		offers.filter((o) => ACTIVE_OFFER.has(o.status)),
		(o) => o.member_id
	);
	return {
		tutors: accounts.map((a) => ({
			...toAccountRow(a),
			subjects: (a.subjects ?? []).map(label).sort((x, y) => x.localeCompare(y)),
			partnerships: partnershipsOf(a.id),
			offers: offersOf(a.id)
		}))
	};
};
