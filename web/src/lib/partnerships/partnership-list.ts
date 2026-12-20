import { m } from '#lib/paraglide/messages.js';
import type { Partnership } from '#lib/server/api/client.js';

export const PARTNERSHIP_TABS = ['active', 'ended'] as const;
export type PartnershipStatus = (typeof PARTNERSHIP_TABS)[number];

/** A partnership in the admin's list. */
export function toPartnershipRow(p: Partnership, subjectLabel: (id: string) => string) {
	return {
		id: p.id,
		student: p.student.name,
		year: p.student.year,
		/** Who added the student, usually a parent. */
		owner: p.student_owner.name,
		member: p.member.name,
		subjects: p.subjects.map((s) => ({ label: subjectLabel(s.subject_id), hours: s.hours })),
		origin: p.origin,
		status: p.status,
		createdAt: p.created_at,
		endedAt: p.ended_at ?? null
	};
}
export type PartnershipRow = ReturnType<typeof toPartnershipRow>;

/** Where a partnership came from, in an admin's words. */
export const adminOrigins: Record<PartnershipRow['origin'], () => string> = {
	offer: m.partnerships_origin_offer,
	direct: m.partnerships_origin_direct,
	draft: m.partnerships_origin_draft
};

/**
 * The admin's list: partnerships whose student, owner or tutor contains `search`, narrowed to the tab. `counts` are
 * per tab within the search. The latest start or end is on top.
 */
export function partnershipList(rows: PartnershipRow[], search: string, tab: PartnershipStatus) {
	const needle = search.trim().toLocaleLowerCase();
	const found = rows.filter((p) =>
		[p.student, p.owner, p.member].some((text) => text.toLocaleLowerCase().includes(needle))
	);
	const inTab = (status: PartnershipStatus) => found.filter((p) => p.status === status);
	const date = (p: PartnershipRow) => p.endedAt ?? p.createdAt;
	return {
		counts: { active: inTab('active').length, ended: inTab('ended').length },
		partnerships: inTab(tab).sort((a, b) => date(b).localeCompare(date(a)))
	};
}
