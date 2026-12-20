import { HOURS_MAX, HOURS_MIN } from '#lib/forms.js';
import { m } from '#lib/paraglide/messages.js';
import type { Request, Subject } from '#lib/server/api/client.js';
import type { RequestEditData } from './schema';

/** A request as its edit form shows it. Forms only offer whole hours; an admin may have stored a fraction. */
export function requestFormData(request: Request): RequestEditData {
	const wholeHours = (h: number) => Math.min(HOURS_MAX, Math.max(HOURS_MIN, Math.round(h)));
	return {
		subject_ids: request.subjects.map((s) => s.subject_id),
		hours: request.subjects.map((s) => wholeHours(s.hours)),
		public_info: request.public_info
	};
}

/**
 * Only what the form changed. The subjects stay out if they are the same, because the API refuses ones that were
 * turned off and the form rounds fractions.
 */
export function requestChanges(data: RequestEditData, request: Request) {
	const before = requestFormData(request);
	const same =
		data.subject_ids.length === before.subject_ids.length &&
		data.subject_ids.every(
			(id, i) => id === before.subject_ids[i] && data.hours[i] === before.hours[i]
		);
	return {
		...(!same && {
			subjects: data.subject_ids.map((subject_id, i) => ({ subject_id, hours: data.hours[i] }))
		}),
		...(data.public_info !== before.public_info && { public_info: data.public_info })
	};
}

/** Adds the request's own subjects that were turned off to the `pickable` ones, so their rows aren't empty. */
export function withOwnSubjects(
	pickable: { id: string; label: string }[],
	request: Request,
	subjects: Subject[]
) {
	const own = new Set(request.subjects.map((s) => s.subject_id));
	const turnedOff = subjects
		.filter((s) => !s.active && own.has(s.id))
		.map((s) => ({ id: s.id, label: m.subject_turned_off({ subject: s.label }) }));
	return [...pickable, ...turnedOff];
}
