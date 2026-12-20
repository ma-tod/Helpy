import { listOf } from '#lib/account/account-list.js';
import { lastMonths, oldestFirst, perMonth } from '#lib/admin/overview.js';
import { requestState } from '#lib/requests/request-list.js';
import { createApi } from '#lib/server/api/client.js';
import { loadAll, subjectLabel } from '#lib/server/api/load.js';
import type { PageServerLoad } from './$types';

/** What waits for the school (the longest waiting first), the active partnerships and the last months. */
export const load: PageServerLoad = async ({ fetch, locals }) => {
	const api = createApi(fetch, locals.token);
	const [
		{ accounts },
		{ requests },
		{ students },
		{ offers },
		{ drafts },
		{ partnerships },
		subjects
	] = await loadAll('overview', [
		api.GET('/api/v1/accounts'),
		api.GET('/api/v1/requests'),
		api.GET('/api/v1/students'),
		api.GET('/api/v1/offers'),
		api.GET('/api/v1/partnership-drafts'),
		api.GET('/api/v1/partnerships'),
		api.GET('/api/v1/subjects')
	]);
	const label = subjectLabel(subjects);
	const subjectHours = (items: { subject_id: string; hours: number }[]) =>
		items.map((s) => ({ label: label(s.subject_id), hours: s.hours }));
	const studentName = new Map(students.map((s) => [s.id, s.name]));
	const requestStudent = new Map(requests.map((r) => [r.id, studentName.get(r.student_id) ?? '?']));

	const waiting = accounts.filter((a) => a.approval_status === 'pending');
	const active = partnerships.filter((p) => p.status === 'active');
	const latest = active.toSorted((a, b) => b.created_at.localeCompare(a.created_at))[0];
	const months = lastMonths(new Date());

	return {
		accounts: waiting
			.map((a) => ({
				id: a.id,
				name: a.name,
				role: a.privileges,
				year: a.year ?? null,
				list: listOf(a.privileges),
				createdAt: a.created_at
			}))
			.sort(oldestFirst),
		requests: requests
			.filter((r) => requestState(r) === 'hidden')
			.map((r) => ({
				id: r.id,
				student: studentName.get(r.student_id) ?? '?',
				subjects: subjectHours(r.subjects),
				createdAt: r.created_at
			}))
			.sort(oldestFirst),
		offers: offers
			.filter((o) => o.status === 'pending')
			.map((o) => ({
				id: o.id,
				requestId: o.request_id,
				member: o.member?.name ?? '?',
				student: requestStudent.get(o.request_id) ?? '?',
				subjects: subjectHours(o.subjects),
				createdAt: o.created_at
			}))
			.sort(oldestFirst),
		reports: drafts
			.filter((d) => d.status === 'pending')
			.map((d) => ({
				id: d.id,
				member: accounts.find((a) => a.id === d.member_id)?.name ?? '?',
				student: d.student_name,
				subjects: subjectHours(d.subjects),
				createdAt: d.created_at
			}))
			.sort(oldestFirst),
		partnerships: {
			active: active.length,
			latest: latest && {
				id: latest.id,
				student: latest.student.name,
				member: latest.member.name,
				subjects: subjectHours(latest.subjects)
			}
		},
		months,
		activity: {
			requests: perMonth(
				requests.map((r) => r.created_at),
				months
			),
			offers: perMonth(
				offers.map((o) => o.created_at),
				months
			),
			started: perMonth(
				partnerships.map((p) => p.created_at),
				months
			),
			ended: perMonth(
				partnerships.map((p) => p.ended_at),
				months
			)
		}
	};
};
