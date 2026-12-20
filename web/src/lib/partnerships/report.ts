import type { Draft } from '#lib/server/api/client.js';
import type { StatusKey } from '#lib/status.js';
import type { ReportData } from './schema';

/** A tutor's report of tutoring they already give (an API "partnership draft"), ready to show. */
export function toReport(draft: Draft, subjectLabel: (id: string) => string) {
	return {
		id: draft.id,
		status: draft.status,
		student: {
			name: draft.student_name,
			year: draft.student_year,
			email: draft.student_email ?? null
		},
		subjects: draft.subjects.map((s) => ({ label: subjectLabel(s.subject_id), hours: s.hours })),
		info: draft.info,
		createdAt: draft.created_at,
		respondedAt: draft.responded_at ?? null,
		partnershipId: draft.partnership_id ?? null
	};
}

export type Report = ReturnType<typeof toReport>;

/** The badge for a report: "pending" means the school still has to check it. */
export function reportStatus(status: Draft['status']): StatusKey {
	return status === 'pending' ? 'awaiting_review' : status;
}

/** The form's values as the API takes them; an empty email is left out. */
export function toReportBody(data: ReportData) {
	return {
		student_name: data.student_name,
		student_gender: data.student_gender as Draft['student_gender'],
		student_year: data.student_year!,
		student_email: data.student_email || undefined,
		subjects: data.subject_ids.map((subject_id, i) => ({ subject_id, hours: data.hours[i] })),
		info: data.info
	};
}
