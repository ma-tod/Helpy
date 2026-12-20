import type { Partnership } from '#lib/server/api/client.js';

/**
 * A partnership as the parties' pages show it. Contact emails are left out by the API unless the school shows
 * them (`visible_contacts`), hence `null`. `contact` is the student's family; a reported partnership's student was
 * created by the school, so there is no family to name.
 */
export function toPartnershipView(p: Partnership, subjectLabel: (id: string) => string) {
	return {
		id: p.id,
		student: { name: p.student.name, year: p.student.year, email: p.student.email ?? null },
		member: { name: p.member.name, email: p.member.email },
		contact:
			p.origin === 'draft'
				? null
				: {
						name: p.student_owner.name,
						email: (p.student_owner.email as string | undefined) ?? null
					},
		subjects: p.subjects.map((s) => ({ label: subjectLabel(s.subject_id), hours: s.hours })),
		price: p.price ?? null,
		origin: p.origin,
		requestId: p.request_id ?? null,
		offerId: p.offer_id ?? null,
		active: p.status === 'active',
		createdAt: p.created_at,
		endedAt: p.ended_at ?? null,
		endReason: p.end_reason ?? null
	};
}

export type PartnershipView = ReturnType<typeof toPartnershipView>;
