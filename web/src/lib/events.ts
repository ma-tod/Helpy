import { formatHours, formatPrice } from '#lib/format.js';
import { genderLabels, type Gender } from '#lib/forms.js';
import { m } from '#lib/paraglide/messages.js';

/** An event as the API returns it (`GET /<things>/{id}/events`). */
export interface ApiEvent {
	id: string;
	type: string;
	at: string;
	actor_id?: string | null;
	data: Record<string, unknown>;
}

export type TimelineIcon =
	| 'created'
	| 'changed'
	| 'placed'
	| 'closed'
	| 'seen'
	| 'published'
	| 'hidden'
	| 'partnership'
	| 'ended'
	| 'forwarded'
	| 'declined'
	| 'withdrawn'
	| 'shrunk'
	| 'reminded';

export interface TimelineChange {
	label: string;
	before: string;
	after: string;
}

/** One line in the history, ready to show. */
export interface TimelineEntry {
	id: string;
	icon: TimelineIcon;
	title: string;
	at: string;
	byYou: boolean;
	/** Who did it, where the viewer may know (admins). */
	by?: string;
	changes: TimelineChange[];
	/** Free text that belongs to the event, e.g. why a partnership ended. */
	note?: string;
}

/**
 * The admin's text for the tutor, kept with forwarding/accepting and creating a partnership.*/
function memberMessage(event: ApiEvent): string | undefined {
	const text = event.data.member_message;
	return typeof text === 'string' && text ? m.event_member_message({ text }) : undefined;
}

interface Change<T> {
	before: T;
	after: T;
}
type SubjectHours = { subject_id: string; hours: number }[];

/** "Maths: 1 h -> 2 h", one line per subject whose hours changed; a missing subject is "not included". */
function subjectChanges(
	{ before, after }: Change<SubjectHours>,
	subjectLabel: (id: string) => string
): TimelineChange[] {
	const hoursIn = (list: SubjectHours, id: string) => list.find((s) => s.subject_id === id)?.hours;
	const show = (hours?: number) =>
		hours === undefined ? m.timeline_not_included() : m.hours_short({ hours: formatHours(hours) });
	const ids = [...new Set([...before, ...after].map((s) => s.subject_id))];
	return ids
		.filter((id) => hoursIn(before, id) !== hoursIn(after, id))
		.map((id) => ({
			label: subjectLabel(id),
			before: show(hoursIn(before, id)),
			after: show(hoursIn(after, id))
		}));
}

/** Who did it, from every account's name by id; only admins have those. */
function actorName(event: ApiEvent, names?: Map<string, string>): string | undefined {
	if (!names || !event.actor_id) return undefined;
	return names.get(event.actor_id) ?? m.requests_owner_deleted();
}

/**
 * A request's history, newest first. The API leaves out what a parent can't see (visibility, admin notes). Admins
 * pass `names`, every account's name by id, to see who did something.
 */
export function requestTimeline(
	events: ApiEvent[],
	{
		subjectLabel,
		me,
		names
	}: { subjectLabel: (id: string) => string; me: string; names?: Map<string, string> }
): TimelineEntry[] {
	const entries = events.map((event): TimelineEntry | null => {
		const base = {
			id: event.id,
			at: event.at,
			byYou: !!me && event.actor_id === me,
			by: actorName(event, names)
		};
		const causedByOffer = !!event.data.caused_by;
		switch (event.type) {
			case 'request.created':
				return { ...base, icon: 'created', title: m.event_request_created(), changes: [] };
			case 'request.updated': {
				const changes = (event.data.changes ?? {}) as Record<string, Change<unknown>>;
				const lines: TimelineChange[] = [];
				if (changes.subjects) {
					lines.push(...subjectChanges(changes.subjects as Change<SubjectHours>, subjectLabel));
				}
				for (const [field, label] of [
					['public_info', m.request_info()],
					['admin_notes', m.account_notes()]
				]) {
					if (!changes[field]) continue;
					const { before, after } = changes[field] as Change<string>;
					lines.push({
						label,
						before: before || m.timeline_empty_value(),
						after: after || m.timeline_empty_value()
					});
				}
				const visibility = changes.visibility_status as Change<'hidden' | 'public'> | undefined;
				if (visibility && lines.length === 0) {
					return visibility.after === 'public'
						? { ...base, icon: 'published', title: m.event_request_published(), changes: [] }
						: { ...base, icon: 'hidden', title: m.event_request_hidden(), changes: [] };
				}
				// Only fields the parent can't see changed (e.g. the school published it): nothing to show.
				if (lines.length === 0 && !causedByOffer) return null;
				const fields = Object.keys(changes);
				const only = fields.length === 1 ? fields[0] : undefined;
				return {
					...base,
					icon: causedByOffer ? 'placed' : 'changed',
					title: causedByOffer
						? m.event_request_partly_placed()
						: only === 'public_info'
							? m.event_request_info_changed()
							: only === 'admin_notes'
								? m.event_request_notes_changed()
								: m.event_request_updated(),
					changes: lines
				};
			}
			case 'request.closed':
				// By an accepted offer that took the last hours, or by hand.
				if (causedByOffer) {
					return { ...base, icon: 'placed', title: m.event_request_placed(), changes: [] };
				}
				return event.data.successful
					? { ...base, icon: 'placed', title: m.event_request_closed_placed(), changes: [] }
					: { ...base, icon: 'closed', title: m.event_request_closed(), changes: [] };
			// Admins only; without an actor it was the automatic reminder.
			case 'request.reminded':
				return {
					...base,
					by: base.by ?? m.timeline_automatic(),
					icon: 'reminded',
					title: m.event_request_reminded({ count: Number(event.data.recipients ?? 0) }),
					changes: []
				};
			case 'request.seen_by_admin':
				return names
					? { ...base, icon: 'seen', title: m.event_request_seen_admin(), changes: [] }
					: { ...base, byYou: false, icon: 'seen', title: m.event_request_seen(), changes: [] };
			default:
				return null;
		}
	});
	return entries
		.filter((e): e is TimelineEntry => e !== null)
		.sort((a, b) => b.at.localeCompare(a.at));
}

/** An offer's history for the tutor who made it, newest first. */
export function offerTimeline(
	events: ApiEvent[],
	{ subjectLabel, me }: { subjectLabel: (id: string) => string; me: string }
): TimelineEntry[] {
	/** Subjects, price and message, as far as they changed. */
	function offerChanges(event: ApiEvent): TimelineChange[] {
		const changes = (event.data.changes ?? {}) as Record<string, Change<unknown>>;
		const lines: TimelineChange[] = [];
		if (changes.subjects) {
			lines.push(...subjectChanges(changes.subjects as Change<SubjectHours>, subjectLabel));
		}
		if (changes.price) {
			const { before, after } = changes.price as Change<number | null>;
			const show = (price: number | null) =>
				price ? formatPrice(price) : m.timeline_empty_value();
			lines.push({ label: m.offer_price(), before: show(before), after: show(after) });
		}
		if (changes.additional_info) {
			const { before, after } = changes.additional_info as Change<string>;
			lines.push({
				label: m.offer_message_short(),
				before: before || m.timeline_empty_value(),
				after: after || m.timeline_empty_value()
			});
		}
		return lines;
	}

	const entries = events.map((event): TimelineEntry | null => {
		const base = { id: event.id, at: event.at, byYou: !!me && event.actor_id === me };
		const plain = (icon: TimelineIcon, title: string): TimelineEntry => ({
			...base,
			icon,
			title,
			changes: []
		});
		switch (event.type) {
			case 'offer.created':
				return plain('created', m.event_offer_created());
			case 'offer.updated':
				return { ...plain('changed', m.event_offer_updated()), changes: offerChanges(event) };
			case 'offer.forwarded':
				return { ...plain('forwarded', m.event_offer_forwarded()), note: memberMessage(event) };
			case 'offer.accepted':
				return { ...plain('partnership', m.event_offer_accepted()), note: memberMessage(event) };
			case 'offer.declined':
				return event.data.caused_by
					? { ...plain('declined', m.event_offer_declined_automatically()), byYou: false }
					: plain('declined', m.event_offer_declined());
			case 'offer.withdrawn':
				return plain('withdrawn', m.event_offer_withdrawn());
			case 'offer.resubmitted':
				return { ...plain('created', m.event_offer_resubmitted()), changes: offerChanges(event) };
			case 'offer.shrunk':
				return {
					...plain('shrunk', m.event_offer_shrunk()),
					byYou: false,
					changes: offerChanges(event)
				};
			case 'offer.seen_by_admin':
				return { ...plain('seen', m.event_offer_seen()), byYou: false };
			default:
				return null;
		}
	});
	return entries
		.filter((e): e is TimelineEntry => e !== null)
		.sort((a, b) => b.at.localeCompare(a.at));
}

/** A report's (partnership draft's) history for the tutor who sent it, newest first. */
export function reportTimeline(
	events: ApiEvent[],
	{ subjectLabel, me }: { subjectLabel: (id: string) => string; me: string }
): TimelineEntry[] {
	const text = (label: string, change: Change<unknown>): TimelineChange => {
		const show = (value: unknown) =>
			typeof value === 'string' && value ? value : m.timeline_empty_value();
		return { label, before: show(change.before), after: show(change.after) };
	};
	function reportChanges(event: ApiEvent): TimelineChange[] {
		const changes = (event.data.changes ?? {}) as Record<string, Change<unknown>>;
		const lines: TimelineChange[] = [];
		if (changes.student_name) lines.push(text(m.field_name(), changes.student_name));
		if (changes.student_year) {
			const { before, after } = changes.student_year as Change<number>;
			lines.push({
				label: m.field_year(),
				before: m.year_option({ year: before }),
				after: m.year_option({ year: after })
			});
		}
		if (changes.student_gender) {
			const { before, after } = changes.student_gender as Change<Gender>;
			lines.push({
				label: m.field_gender(),
				before: genderLabels[before](),
				after: genderLabels[after]()
			});
		}
		if (changes.student_email) lines.push(text(m.field_email(), changes.student_email));
		if (changes.subjects) {
			lines.push(...subjectChanges(changes.subjects as Change<SubjectHours>, subjectLabel));
		}
		if (changes.info) lines.push(text(m.report_info(), changes.info));
		return lines;
	}

	const entries = events.map((event): TimelineEntry | null => {
		const base = { id: event.id, at: event.at, byYou: !!me && event.actor_id === me, changes: [] };
		switch (event.type) {
			case 'draft.created':
				return { ...base, icon: 'created', title: m.event_report_created() };
			case 'draft.updated':
				return {
					...base,
					icon: 'changed',
					title: m.event_report_updated(),
					changes: reportChanges(event)
				};
			case 'draft.accepted':
				return {
					...base,
					icon: 'partnership',
					title: m.event_report_accepted(),
					note: memberMessage(event)
				};
			case 'draft.declined':
				return { ...base, icon: 'declined', title: m.event_report_declined() };
			case 'draft.withdrawn':
				return { ...base, icon: 'withdrawn', title: m.event_report_withdrawn() };
			default:
				return null;
		}
	});
	return entries
		.filter((e): e is TimelineEntry => e !== null)
		.sort((a, b) => b.at.localeCompare(a.at));
}

/** A partnership's history, newest first. Admins pass `names` as for a request's history. */
export function partnershipTimeline(
	events: ApiEvent[],
	{
		subjectLabel,
		me,
		names
	}: { subjectLabel: (id: string) => string; me: string; names?: Map<string, string> }
): TimelineEntry[] {
	const entries = events.map((event): TimelineEntry | null => {
		const base = {
			id: event.id,
			at: event.at,
			byYou: !!me && event.actor_id === me,
			by: actorName(event, names)
		};
		switch (event.type) {
			case 'partnership.created':
				return {
					...base,
					icon: 'partnership',
					title: m.event_partnership_created(),
					changes: [],
					note: memberMessage(event)
				};
			case 'partnership.subjects_changed': {
				const changes = (event.data.changes ?? {}) as Record<string, Change<unknown>>;
				const lines = changes.subjects
					? subjectChanges(changes.subjects as Change<SubjectHours>, subjectLabel)
					: [];
				return { ...base, icon: 'changed', title: m.event_partnership_subjects(), changes: lines };
			}
			// Admins only.
			case 'partnership.notes_changed': {
				const changes = (event.data.changes ?? {}) as Record<string, Change<string>>;
				return {
					...base,
					icon: 'changed',
					title: m.event_request_notes_changed(),
					changes: [
						{
							label: m.account_notes(),
							before: changes.admin_notes?.before || m.timeline_empty_value(),
							after: changes.admin_notes?.after || m.timeline_empty_value()
						}
					]
				};
			}
			case 'partnership.ended': {
				const reason = event.data.end_reason;
				return {
					...base,
					icon: 'ended',
					title: m.event_partnership_ended(),
					changes: [],
					note: typeof reason === 'string' ? reason : undefined
				};
			}
			default:
				return null;
		}
	});
	return entries
		.filter((e): e is TimelineEntry => e !== null)
		.sort((a, b) => b.at.localeCompare(a.at));
}
