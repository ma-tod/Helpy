import type { Api } from '#lib/server/api/client.js';
import { loadAll, subjectLabel } from '#lib/server/api/load.js';

/** An offer the school passed on to the parent, ready to show. */
export interface ForwardedOffer {
	id: string;
	requestId: string;
	member: { name: string; bio: string };
	student: string;
	subjects: { label: string; hours: number }[];
	price: number | null;
	message: string;
}

/** Number of offers waiting for the parent's decision, for the menu. */
export async function countForwardedOffers(api: Api): Promise<number> {
	const { data } = await api.GET('/api/v1/offers', { params: { query: { status: 'forwarded' } } });
	return data?.offers.length ?? 0;
}

/** Offers waiting for the parent's decision, oldest first, optionally for one request only. */
export async function loadForwardedOffers(api: Api, requestId?: string): Promise<ForwardedOffer[]> {
	const [offers, requests, students, subjects] = await loadAll('offers', [
		api.GET('/api/v1/offers', {
			params: { query: { status: 'forwarded', request_id: requestId } }
		}),
		api.GET('/api/v1/requests', { params: { query: { own: true } } }),
		api.GET('/api/v1/students'),
		api.GET('/api/v1/subjects')
	]);

	const studentOf = new Map(requests.requests.map((r) => [r.id, r.student_id]));
	const studentNames = new Map(students.students.map((s) => [s.id, s.name]));
	const label = subjectLabel(subjects);

	return offers.offers
		.toSorted((a, b) => a.created_at.localeCompare(b.created_at))
		.map((offer) => ({
			id: offer.id,
			requestId: offer.request_id,
			member: { name: offer.member?.name ?? '?', bio: offer.member?.public_bio ?? '' },
			student: studentNames.get(studentOf.get(offer.request_id) ?? '') ?? '?',
			subjects: offer.subjects.map((s) => ({
				label: label(s.subject_id),
				hours: s.hours
			})),
			price: offer.price ?? null,
			message: offer.additional_info
		}));
}
