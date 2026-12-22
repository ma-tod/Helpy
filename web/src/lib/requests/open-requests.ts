import { ACTIVE_OFFER } from '#lib/offers/my-offer.js';
import type { Offer, Request } from '#lib/server/api/client.js';
import { requestStudent } from '#lib/requests/request-student.js';

/** The requests a tutor can make an offer on, newest first, with their own active offer if there is one. */
export function toOpenRequests(
	requests: Request[],
	offers: Offer[],
	subjectLabel: (id: string) => string
) {
	const myOffer = new Map(
		offers.filter((o) => ACTIVE_OFFER.has(o.status)).map((o) => [o.request_id, o.id])
	);
	// Members only get public, open requests of others (and their own, which they can't offer on).
	return requests
		.filter((r) => !r.is_own && !r.closed)
		.toSorted((a, b) => b.created_at.localeCompare(a.created_at))
		.map((r) => ({
			id: r.id,
			subjects: r.subjects.map((s) => ({
				id: s.subject_id,
				label: subjectLabel(s.subject_id),
				hours: s.hours
			})),
			info: r.public_info,
			student: requestStudent(r),
			offerId: myOffer.get(r.id) ?? null
		}));
}

export type OpenRequest = ReturnType<typeof toOpenRequests>[number];

/**
 * For the tutor's overview: open requests that need at least one of the tutor's subjects, and how many others
 * there are. Requests they already made an offer on count as neither.
 */
export function matchRequests(open: OpenRequest[], mySubjects: string[]) {
	const todo = open.filter((r) => !r.offerId);
	const matching = todo.filter((r) => r.subjects.some((s) => mySubjects.includes(s.id)));
	return { matching, others: todo.length - matching.length };
}
