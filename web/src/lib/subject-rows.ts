import { HOURS_MAX, HOURS_MIN } from '#lib/forms.js';
import { m } from '#lib/paraglide/messages.js';
import type { Subject } from '#lib/server/api/client.js';

// Editing the subjects and hours an item already has, in the form's `subject-rows.svelte`.

type SubjectHours = { subject_id: string; hours: number }[];
type Rows = { subject_ids: string[]; hours: number[] };

/** The form's two lists. Forms only offer whole hours; an admin may have stored a fraction. */
export function toSubjectRows(subjects: SubjectHours): Rows {
	const wholeHours = (h: number) => Math.min(HOURS_MAX, Math.max(HOURS_MIN, Math.round(h)));
	return {
		subject_ids: subjects.map((s) => s.subject_id),
		hours: subjects.map((s) => wholeHours(s.hours))
	};
}

/**
 * The subjects to send, or null if the form left them as they are. Then they mustn't be sent, because the API
 * refuses ones that were turned off and the form rounds fractions.
 */
export function changedSubjects(rows: Rows, current: SubjectHours): SubjectHours | null {
	const before = toSubjectRows(current);
	const same =
		rows.subject_ids.length === before.subject_ids.length &&
		rows.subject_ids.every(
			(id, i) => id === before.subject_ids[i] && rows.hours[i] === before.hours[i]
		);
	return same
		? null
		: rows.subject_ids.map((subject_id, i) => ({ subject_id, hours: rows.hours[i] }));
}

/** Adds the item's own subjects that were turned off to the `pickable` ones, so their rows aren't empty. */
export function withOwnSubjects(
	pickable: { id: string; label: string }[],
	own: SubjectHours,
	subjects: Subject[]
) {
	const ids = new Set(own.map((s) => s.subject_id));
	const turnedOff = subjects
		.filter((s) => !s.active && ids.has(s.id))
		.map((s) => ({ id: s.id, label: m.subject_turned_off({ subject: s.label }) }));
	return [...pickable, ...turnedOff];
}
