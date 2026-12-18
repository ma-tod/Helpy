import type { Partnership } from '#lib/server/api/client.js';

/** A partnership as the parent's pages show it. */
export function toPartnershipView(p: Partnership, subjectLabel: (id: string) => string) {
	return {
		id: p.id,
		student: p.student.name,
		member: { name: p.member.name, email: p.member.email },
		subjects: p.subjects.map((s) => ({ label: subjectLabel(s.subject_id), hours: s.hours })),
		price: p.price ?? null,
		origin: p.origin,
		requestId: p.request_id ?? null,
		active: p.status === 'active',
		createdAt: p.created_at,
		endedAt: p.ended_at ?? null,
		endReason: p.end_reason ?? null
	};
}

export type PartnershipView = ReturnType<typeof toPartnershipView>;
