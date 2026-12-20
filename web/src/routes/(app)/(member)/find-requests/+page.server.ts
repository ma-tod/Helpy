import { createApi } from '#lib/server/api/client.js';
import { loadAll, subjectLabel } from '#lib/server/api/load.js';
import { toOpenRequests } from '#lib/requests/open-requests.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ fetch, locals, url }) => {
	const api = createApi(fetch, locals.token);
	const [requests, subjects, offers] = await loadAll('requests', [
		api.GET('/api/v1/requests'),
		api.GET('/api/v1/subjects'),
		api.GET('/api/v1/offers')
	]);

	const label = subjectLabel(subjects);
	const open = toOpenRequests(requests.requests, offers.offers, label);

	// Filter chips: only subjects someone is looking for right now.
	const filters = [...new Map(open.flatMap((r) => r.subjects.map((s) => [s.id, s.label])))]
		.map(([id, label]) => ({ id, label }))
		.toSorted((a, b) => a.label.localeCompare(b.label));
	// Several subjects (?subject=a&subject=b): requests that need at least one of them.
	const known = new Set(filters.map((f) => f.id));
	const picked = [...new Set(url.searchParams.getAll('subject'))].filter((id) => known.has(id));

	return {
		filters,
		picked,
		requests: picked.length
			? open.filter((r) => r.subjects.some((s) => picked.includes(s.id)))
			: open,
		total: open.length
	};
};
