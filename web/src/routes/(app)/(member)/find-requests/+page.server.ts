import { createApi } from '#lib/server/api/client.js';
import { loadAll, subjectLabel } from '#lib/server/api/load.js';
import type { PageServerLoad } from './$types';

/** Offers that still count: one of these per request at most. */
const ACTIVE = new Set(['pending', 'forwarded']);

export const load: PageServerLoad = async ({ fetch, locals, url }) => {
	const api = createApi(fetch, locals.token);
	const [requests, subjects, offers] = await loadAll('requests', [
		api.GET('/api/v1/requests'),
		api.GET('/api/v1/subjects'),
		api.GET('/api/v1/offers')
	]);

	const label = subjectLabel(subjects);
	const myOffer = new Map(
		offers.offers.filter((o) => ACTIVE.has(o.status)).map((o) => [o.request_id, o.id])
	);
	// Members only get public, open requests of others (and their own, which they can't offer on).
	const open = requests.requests
		.filter((r) => !r.is_own && !r.closed)
		.toSorted((a, b) => b.created_at.localeCompare(a.created_at))
		.map((r) => ({
			id: r.id,
			subjects: r.subjects.map((s) => ({
				id: s.subject_id,
				label: label(s.subject_id),
				hours: s.hours
			})),
			info: r.public_info,
			offerId: myOffer.get(r.id) ?? null
		}));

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
