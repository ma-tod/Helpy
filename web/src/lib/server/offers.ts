import { error } from '@sveltejs/kit';
import type { Api } from '#lib/server/api/client.js';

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
	const [offers, requests, students, subjects] = await Promise.all([
		api.GET('/api/v1/offers', {
			params: { query: { status: 'forwarded', request_id: requestId } }
		}),
		api.GET('/api/v1/requests', { params: { query: { own: true } } }),
		api.GET('/api/v1/students'),
		api.GET('/api/v1/subjects')
	]);
	if (!offers.data || !requests.data || !students.data || !subjects.data) {
		error(502, 'API could not load the offers');
	}

	// Member names and bios: everyone may read them.
	const memberIds = [...new Set(offers.data.offers.map((o) => o.member_id))];
	const members = new Map(
		await Promise.all(
			memberIds.map(async (id) => {
				const { data } = await api.GET('/api/v1/accounts/{account_id}', {
					params: { path: { account_id: id } }
				});
				return [id, { name: data?.name ?? '?', bio: data?.public_bio ?? '' }] as const;
			})
		)
	);
	const studentOf = new Map(requests.data.requests.map((r) => [r.id, r.student_id]));
	const studentNames = new Map(students.data.students.map((s) => [s.id, s.name]));
	const labels = new Map(subjects.data.map((s) => [s.id, s.label]));

	return offers.data.offers
		.toSorted((a, b) => a.created_at.localeCompare(b.created_at))
		.map((offer) => ({
			id: offer.id,
			requestId: offer.request_id,
			member: members.get(offer.member_id) ?? { name: '?', bio: '' },
			student: studentNames.get(studentOf.get(offer.request_id) ?? '') ?? '?',
			subjects: offer.subjects.map((s) => ({
				label: labels.get(s.subject_id) ?? '?',
				hours: s.hours
			})),
			price: offer.price ?? null,
			message: offer.additional_info
		}));
}
