import { error } from '@sveltejs/kit';
import { createApi } from '#lib/server/api/client.js';
import type { PageServerLoad } from './$types';

/** Offers that still count: one of these per request at most. */
const ACTIVE = new Set(['pending', 'forwarded']);

export const load: PageServerLoad = async ({ fetch, locals, url }) => {
	const api = createApi(fetch, locals.token);
	const [requests, subjects, offers] = await Promise.all([
		api.GET('/api/v1/requests'),
		api.GET('/api/v1/subjects'),
		api.GET('/api/v1/offers')
	]);
	if (!requests.data || !subjects.data || !offers.data)
		error(502, 'API could not load the requests');

	const labels = new Map(subjects.data.map((s) => [s.id, s.label]));
	const myOffer = new Map(
		offers.data.offers.filter((o) => ACTIVE.has(o.status)).map((o) => [o.request_id, o.id])
	);
	// Members only get public, open requests of others (and their own, which they can't offer on).
	const open = requests.data.requests
		.filter((r) => !r.is_own && !r.closed)
		.toSorted((a, b) => b.created_at.localeCompare(a.created_at))
		.map((r) => ({
			id: r.id,
			subjects: r.subjects.map((s) => ({
				id: s.subject_id,
				label: labels.get(s.subject_id) ?? '?',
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
