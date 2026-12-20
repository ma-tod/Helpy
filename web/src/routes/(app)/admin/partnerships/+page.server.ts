import { toPartnershipRow } from '#lib/partnerships/partnership-list.js';
import { createApi } from '#lib/server/api/client.js';
import { loadAll, subjectLabel } from '#lib/server/api/load.js';
import type { PageServerLoad } from './$types';

/** All partnerships at once: the page filters them itself (tab and search are in the address). */
export const load: PageServerLoad = async ({ fetch, locals }) => {
	const api = createApi(fetch, locals.token);
	const [{ partnerships }, subjects] = await loadAll('partnerships', [
		api.GET('/api/v1/partnerships'),
		api.GET('/api/v1/subjects')
	]);
	const label = subjectLabel(subjects);
	return { partnerships: partnerships.map((p) => toPartnershipRow(p, label)) };
};
