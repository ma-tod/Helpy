import type { Account, Request, Subject } from '#lib/server/api/client.js';
import type { FieldError } from '#lib/forms.js';

/** The admin's list: by name, the ones that are turned off last, with what depends on each. */
export function subjectList(subjects: Subject[], requests: Request[], accounts: Account[]) {
	const open = requests.filter((r) => !r.closed);
	const tutors = accounts.filter(
		(a) => a.privileges === 'member' && a.approval_status === 'approved'
	);
	return subjects
		.map(({ id, label, active }) => ({
			id,
			label,
			active,
			openRequests: open.filter((r) => r.subjects.some((s) => s.subject_id === id)).length,
			tutors: tutors.filter((a) => a.subjects?.includes(id)).length
		}))
		.sort((a, b) => Number(b.active) - Number(a.active) || a.label.localeCompare(b.label));
}
export type SubjectRow = ReturnType<typeof subjectList>[number];

/** The API allows two subjects of the same name; nobody could tell them apart. `id` is the one being renamed. */
export function labelProblem(label: string, id: string, subjects: Subject[]): FieldError | null {
	const plain = (text: string) => text.trim().replace(/\s+/g, ' ').toLocaleLowerCase();
	const same = subjects.filter((s) => s.id !== id && plain(s.label) === plain(label));
	if (same.length === 0) return null;
	return same.some((s) => s.active) ? 'subject_exists' : 'subject_exists_off';
}
