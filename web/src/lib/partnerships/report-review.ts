import type { Account, Draft } from '#lib/server/api/client.js';
import { toReport } from './report';

/** A tutor's report as an admin checks it. `partnerships` are the ids of those that still exist. */
export function toReviewReport(
	draft: Draft,
	accounts: Account[],
	partnerships: Set<string>,
	subjectLabel: (id: string) => string
) {
	const report = toReport(draft, subjectLabel);
	return {
		...report,
		gender: draft.student_gender,
		member: {
			id: draft.member_id,
			name: accounts.find((a) => a.id === draft.member_id)?.name ?? '?'
		},
		partnershipId:
			report.partnershipId && partnerships.has(report.partnershipId) ? report.partnershipId : null
	};
}
export type ReviewReport = ReturnType<typeof toReviewReport>;

export const REPORT_TABS = ['pending', 'done'] as const;
export type ReportTab = (typeof REPORT_TABS)[number];

/**
 * The admin's list: reports whose student or tutor contains `search`, narrowed to the tab. `counts` are per tab
 * within the search. The longest waiting is on top, of the others the latest decision.
 */
export function reportList(reports: ReviewReport[], search: string, tab: ReportTab) {
	const needle = search.trim().toLocaleLowerCase();
	const found = reports.filter((r) =>
		[r.student.name, r.member.name].some((text) => text.toLocaleLowerCase().includes(needle))
	);
	const pending = found.filter((r) => r.status === 'pending');
	const done = found.filter((r) => r.status !== 'pending');
	const decided = (r: ReviewReport) => r.respondedAt ?? r.createdAt;
	return {
		counts: { pending: pending.length, done: done.length },
		reports:
			tab === 'pending'
				? pending.sort((a, b) => a.createdAt.localeCompare(b.createdAt))
				: done.sort((a, b) => decided(b).localeCompare(decided(a)))
	};
}

/** Students who are probably the reported one: the same name, the same year first. At most three. */
export function likelyStudents<T extends { name: string; year: number }>(
	report: { student: { name: string; year: number } },
	students: T[]
): T[] {
	const plain = (name: string) => name.trim().replace(/\s+/g, ' ').toLocaleLowerCase();
	const { name, year } = report.student;
	const distance = (s: T) => Math.abs(s.year - year);
	return students
		.filter((s) => plain(s.name) === plain(name))
		.sort((a, b) => distance(a) - distance(b))
		.slice(0, 3);
}
