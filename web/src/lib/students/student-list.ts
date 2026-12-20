import type { Account, Partnership, Request, Student } from '#lib/server/api/client.js';

export const STUDENT_TABS = ['all', 'school'] as const;
export type StudentTab = (typeof STUDENT_TABS)[number];

/** A student in the admin's list. */
export interface StudentRow {
	id: string;
	name: string;
	year: number;
	email: string | null;
	/** The parent's or teacher's account it belongs to; null if an admin added it or that account is deleted. */
	owner: string | null;
	/** Why there is no owner. */
	ownerDeleted: boolean;
	activePartnerships: number;
	openRequests: number;
}

export function toStudentRows(
	students: Student[],
	accounts: Account[],
	requests: Request[],
	partnerships: Partnership[]
): StudentRow[] {
	const accountOf = new Map(accounts.map((a) => [a.id, a]));
	const count = (ids: (string | undefined)[]) => {
		const counts = new Map<string | undefined, number>();
		for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
		return (id: string) => counts.get(id) ?? 0;
	};
	const openRequests = count(requests.filter((r) => !r.closed).map((r) => r.student_id));
	const activePartnerships = count(
		partnerships.filter((p) => p.status === 'active').map((p) => p.student.id)
	);
	return students.map((s) => {
		const owner = accountOf.get(s.created_by);
		return {
			id: s.id,
			name: s.name,
			year: s.year,
			email: s.email ?? null,
			owner: owner && owner.privileges !== 'admin' ? owner.name : null,
			ownerDeleted: !owner,
			activePartnerships: activePartnerships(s.id),
			openRequests: openRequests(s.id)
		};
	});
}

/**
 * The admin's list by name: students whose name, email or owner contains `search`, narrowed to the tab (`school` =
 * no parent or teacher sees them). `counts` are per tab within the search.
 */
export function studentList(rows: StudentRow[], search: string, tab: StudentTab) {
	const needle = search.trim().toLocaleLowerCase();
	const found = rows.filter((s) =>
		[s.name, s.email ?? '', s.owner ?? ''].some((text) => text.toLocaleLowerCase().includes(needle))
	);
	const school = found.filter((s) => s.owner === null);
	return {
		counts: { all: found.length, school: school.length },
		students: (tab === 'all' ? found : school).toSorted((a, b) => a.name.localeCompare(b.name))
	};
}
