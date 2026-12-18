import { createApi } from '#lib/server/api/client.js';
import { loadAll, subjectLabel } from '#lib/server/api/load.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ fetch, locals }) => {
	const api = createApi(fetch, locals.token);
	const [requests, students, subjects, offers, partnerships] = await loadAll('requests', [
		api.GET('/api/v1/requests', { params: { query: { own: true } } }),
		api.GET('/api/v1/students'),
		api.GET('/api/v1/subjects'),
		api.GET('/api/v1/offers', { params: { query: { status: 'forwarded' } } }),
		api.GET('/api/v1/partnerships')
	]);

	const studentsById = new Map(students.students.map((s) => [s.id, s]));
	const label = subjectLabel(subjects);
	// A placed request links to the partnership that came out of it (the first, if there are several).
	const partnershipOf = new Map<string, string>();
	for (const p of partnerships.partnerships) {
		if (p.request_id && !partnershipOf.has(p.request_id)) partnershipOf.set(p.request_id, p.id);
	}
	const offerCounts = new Map<string, number>();
	for (const offer of offers.offers) {
		offerCounts.set(offer.request_id, (offerCounts.get(offer.request_id) ?? 0) + 1);
	}
	return {
		// Open ones first, newest first.
		requests: requests.requests
			.toSorted(
				(a, b) => Number(a.closed) - Number(b.closed) || b.created_at.localeCompare(a.created_at)
			)
			.map((r) => {
				const student = studentsById.get(r.student_id);
				return {
					id: r.id,
					student: { name: student?.name ?? '?', year: student?.year },
					subjects: r.subjects.map((s) => ({
						label: label(s.subject_id),
						hours: s.hours
					})),
					public_info: r.public_info,
					closed: r.closed,
					successful: r.successful === true,
					offers: offerCounts.get(r.id) ?? 0,
					partnershipId: r.successful ? (partnershipOf.get(r.id) ?? null) : null
				};
			})
	};
};
