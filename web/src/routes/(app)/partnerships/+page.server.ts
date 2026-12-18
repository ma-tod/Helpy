import { createApi } from '#lib/server/api/client.js';
import { loadAll, subjectLabel } from '#lib/server/api/load.js';
import { toPartnershipView } from '#lib/partnerships/partnership-view.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ fetch, locals, url }) => {
	const api = createApi(fetch, locals.token);
	const ended = url.searchParams.has('ended');
	const [partnerships, subjects] = await loadAll('partnerships', [
		api.GET('/api/v1/partnerships', {
			params: { query: { status: ended ? 'ended' : 'active' } }
		}),
		api.GET('/api/v1/subjects')
	]);

	const label = subjectLabel(subjects);
	return {
		ended,
		// Newest first: recently ended / recently started on top.
		partnerships: partnerships.partnerships
			.map((p) => toPartnershipView(p, label))
			.sort((a, b) => (b.endedAt ?? b.createdAt).localeCompare(a.endedAt ?? a.createdAt))
	};
};
