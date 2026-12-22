import type { Account, Offer, Request, Student } from '#lib/server/api/client.js';
import type { StatusKey } from '#lib/status.js';
import { ACTIVE_OFFER } from './my-offer';

export interface SubjectHours {
	id: string;
	label: string;
	hours: number;
}

/** An offer as an admin reviews it. */
export function toReviewOffer(offer: Offer, subjectLabel: (id: string) => string) {
	return {
		id: offer.id,
		requestId: offer.request_id,
		member: { id: offer.member_id, name: offer.member?.name ?? '?' },
		status: offer.status,
		subjects: offer.subjects.map((s): SubjectHours => ({
			id: s.subject_id,
			label: subjectLabel(s.subject_id),
			hours: s.hours
		})),
		price: offer.price ?? null,
		message: offer.additional_info,
		memberMessage: offer.member_message ?? '',
		createdAt: offer.created_at,
		respondedAt: offer.responded_at ?? null
	};
}
export type ReviewOffer = ReturnType<typeof toReviewOffer>;

/** The badge for admins: "pending" waits for them. */
export function reviewStatus(status: Offer['status']): StatusKey {
	return status === 'pending' ? 'awaiting_review' : status;
}

/** The request the offers are for. `owner` is null if that account is deleted. */
export function toReviewRequest(
	request: Request,
	students: Student[],
	accounts: Account[],
	subjectLabel: (id: string) => string
) {
	const owner = accounts.find((a) => a.id === request.created_by);
	return {
		id: request.id,
		student: students.find((s) => s.id === request.student_id)?.name ?? '?',
		owner: owner?.name ?? null,
		/** Only parents and teachers can be asked; otherwise the admin decides alone. */
		forwardable: !!owner && owner.privileges !== 'admin',
		closed: request.closed,
		subjects: request.subjects.map((s): SubjectHours => ({
			id: s.subject_id,
			label: subjectLabel(s.subject_id),
			hours: s.hours
		}))
	};
}
export type ReviewRequest = ReturnType<typeof toReviewRequest>;

export const REVIEW_TABS = ['pending', 'forwarded', 'decided'] as const;
export type ReviewTab = (typeof REVIEW_TABS)[number];

const tabOf = (offer: ReviewOffer): ReviewTab =>
	offer.status === 'pending' || offer.status === 'forwarded' ? offer.status : 'decided';

/** Running offers first, the longest waiting on top; then the decided ones, the latest decision on top. */
export function byUrgency(a: ReviewOffer, b: ReviewOffer): number {
	const [aRuns, bRuns] = [a, b].map((o) => ACTIVE_OFFER.has(o.status));
	if (aRuns !== bRuns) return aRuns ? -1 : 1;
	if (aRuns) return a.createdAt.localeCompare(b.createdAt);
	return (b.respondedAt ?? b.createdAt).localeCompare(a.respondedAt ?? a.createdAt);
}

export interface OfferGroup {
	request: ReviewRequest;
	offers: ReviewOffer[];
}

/**
 * The admin's list: offers whose tutor, student or request owner contains `search`, narrowed to the tab and grouped
 * by request. `counts` are per tab within the search. The group with the most urgent offer comes first.
 */
export function reviewList(
	offers: ReviewOffer[],
	requests: ReviewRequest[],
	search: string,
	tab: ReviewTab
) {
	const needle = search.trim().toLocaleLowerCase();
	const requestOf = new Map(requests.map((r) => [r.id, r]));
	const counts: Record<ReviewTab, number> = { pending: 0, forwarded: 0, decided: 0 };
	const groups = new Map<string, OfferGroup>();
	for (const offer of offers.toSorted(byUrgency)) {
		const request = requestOf.get(offer.requestId);
		if (!request) continue;
		const texts = [offer.member.name, request.student, request.owner ?? ''];
		if (!texts.some((text) => text.toLocaleLowerCase().includes(needle))) continue;
		counts[tabOf(offer)]++;
		if (tabOf(offer) !== tab) continue;
		const group = groups.get(request.id);
		if (group) group.offers.push(offer);
		else groups.set(request.id, { request, offers: [offer] });
	}
	return { counts, groups: [...groups.values()] };
}

/** Whether the request still has everything the offer wants to take; the owner may have changed it meanwhile. */
export function stillFits(offer: ReviewOffer, request: ReviewRequest): boolean {
	return offer.subjects.every((s) =>
		request.subjects.some((open) => open.id === s.id && open.hours >= s.hours)
	);
}

/**
 * What accepting the offer does, as the API will do it (`accept_offer`): the hours left on the request, and what
 * that means for the other running offers on it.
 */
export function acceptEffects(offer: ReviewOffer, request: ReviewRequest, offers: ReviewOffer[]) {
	const hours = request.subjects.map((s) => ({
		label: s.label,
		id: s.id,
		before: s.hours,
		after: Math.max(0, s.hours - (offer.subjects.find((o) => o.id === s.id)?.hours ?? 0))
	}));
	const left = new Map(hours.map((s) => [s.id, s.after]));
	const declined: ReviewOffer[] = [];
	const shrunk: { offer: ReviewOffer; subjects: SubjectHours[] }[] = [];
	for (const other of offers) {
		if (other.id === offer.id || other.requestId !== request.id) continue;
		if (!ACTIVE_OFFER.has(other.status)) continue;
		const subjects = other.subjects
			.map((s) => ({ ...s, hours: Math.min(s.hours, left.get(s.id) ?? 0) }))
			.filter((s) => s.hours > 0);
		const total = (list: SubjectHours[]) => list.reduce((sum, s) => sum + s.hours, 0);
		if (subjects.length === 0) declined.push(other);
		else if (total(subjects) < total(other.subjects)) shrunk.push({ offer: other, subjects });
	}
	return { hours, closes: hours.every((s) => s.after === 0), declined, shrunk };
}
