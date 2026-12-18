import { formatList } from '#lib/format.js';
import { m } from '#lib/paraglide/messages.js';

/** What belongs to one student, for its card and the delete dialog. */
export interface StudentSummary {
	/** Subject labels of each open request. */
	openRequests: string[][];
	activePartnerships: number;
	/** Everything deleting the student takes with it, open or not. */
	requests: number;
	partnerships: number;
}

interface RequestLike {
	student_id: string;
	closed: boolean;
	subjects: { subject_id: string }[];
}

interface PartnershipLike {
	student: { id: string };
	status: string;
}

export function summarize(
	studentId: string,
	requests: RequestLike[],
	partnerships: PartnershipLike[],
	subjectLabel: (id: string) => string
): StudentSummary {
	const own = requests.filter((r) => r.student_id === studentId);
	const linked = partnerships.filter((p) => p.student.id === studentId);
	return {
		openRequests: own
			.filter((r) => !r.closed)
			.map((r) => r.subjects.map((s) => subjectLabel(s.subject_id))),
		activePartnerships: linked.filter((p) => p.status === 'active').length,
		requests: own.length,
		partnerships: linked.length
	};
}

/** "1 open request: Maths and English", "2 open requests, 1 partnership", ... */
export function summaryText(summary: StudentSummary): string {
	const open = summary.openRequests.length;
	const active = summary.activePartnerships;
	if (open === 1 && active === 0) {
		return m.students_open_request({ subjects: formatList(summary.openRequests[0]) });
	}
	const parts = [
		open > 0 && m.students_open_requests({ count: open }),
		active > 0 && m.students_partnerships({ count: active })
	].filter((part) => part !== false);
	return parts.length > 0 ? parts.join(', ') : m.students_nothing_open();
}

/** Text of the delete dialog: what else goes with the student. */
export function deleteText(summary: StudentSummary): string {
	const items = [
		summary.requests > 0 && m.students_requests({ count: summary.requests }),
		summary.partnerships > 0 && m.students_partnerships({ count: summary.partnerships })
	].filter((item) => item !== false);
	return items.length > 0
		? m.students_delete_text_related({ items: formatList(items) })
		: m.students_delete_text();
}
