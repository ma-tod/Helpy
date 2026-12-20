import type { ApiEvent } from '#lib/events.js';
import type { Offer, Partnership } from '#lib/server/api/client.js';
import type { StatusKey } from '#lib/status.js';

/** Statuses an offer can still be changed or withdrawn in. */
export const ACTIVE_OFFER = new Set(['pending', 'forwarded']);

/** The badge for an offer: "pending" is called "waiting for the school". */
export function offerStatus(status: Offer['status']): StatusKey {
	return status === 'pending' ? 'waiting_for_school' : status;
}

/** A tutor's own offer, ready to show. `partnership` only once it was accepted. */
export function toMyOffer(
	offer: Offer,
	subjectLabel: (id: string) => string,
	partnerships: Partnership[] = []
) {
	const partnership = partnerships.find((p) => p.offer_id === offer.id);
	return {
		id: offer.id,
		requestId: offer.request_id,
		status: offer.status,
		subjects: offer.subjects.map((s) => ({ label: subjectLabel(s.subject_id), hours: s.hours })),
		price: offer.price ?? null,
		message: offer.additional_info,
		createdAt: offer.created_at,
		respondedAt: offer.responded_at ?? null,
		partnership: partnership ? { id: partnership.id, student: partnership.student.name } : null
	};
}

export type MyOffer = ReturnType<typeof toMyOffer>;

/** Why the school or someone else's accepted offer changed it without the tutor doing anything. */
export type OfferNotice =
	| { kind: 'shrunk'; taken: number; before: number; after: number }
	| { kind: 'declined_automatically' }
	| { kind: 'request_closed' };

type SubjectHours = { subject_id: string; hours: number }[];
const total = (list: SubjectHours) => list.reduce((sum, s) => sum + s.hours, 0);

/**
 * The notice for the offer's detail page, from its history: declined because someone else took all the hours or the
 * school closed the request, or (while it is still active) made smaller because someone else took some of them.
 */
export function offerNotice(status: Offer['status'], events: ApiEvent[]): OfferNotice | null {
	const latest = (type: string) =>
		events.filter((e) => e.type === type).sort((a, b) => b.at.localeCompare(a.at))[0];
	if (status === 'declined') {
		const cause = latest('offer.declined')?.data.caused_by as { item_type?: string } | undefined;
		if (!cause) return null;
		return { kind: cause.item_type === 'request' ? 'request_closed' : 'declined_automatically' };
	}
	if (!ACTIVE_OFFER.has(status)) return null;
	const shrunk = latest('offer.shrunk');
	const subjects = (shrunk?.data.changes as Record<string, unknown> | undefined)?.subjects as
		{ before: SubjectHours; after: SubjectHours } | undefined;
	if (!subjects) return null;
	const before = total(subjects.before);
	const after = total(subjects.after);
	return { kind: 'shrunk', taken: before - after, before, after };
}
