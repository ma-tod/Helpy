import { error, redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { listOf } from '#lib/account/account-list.js';
import { formatSubjectHours } from '#lib/format.js';
import { requestState, requestStatus } from '#lib/requests/request-list.js';
import { createApi } from '#lib/server/api/client.js';
import { loadAll, subjectLabel } from '#lib/server/api/load.js';
import { summarize } from '#lib/students/summary.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ fetch, locals, params }) => {
	const api = createApi(fetch, locals.token);
	const [student, { accounts }, { requests }, { partnerships }, subjects] = await loadAll(
		'student',
		[
			api.GET('/api/v1/students/{student_id}', { params: { path: { student_id: params.id } } }),
			api.GET('/api/v1/accounts'),
			api.GET('/api/v1/requests'),
			api.GET('/api/v1/partnerships', { params: { query: { student_id: params.id } } }),
			api.GET('/api/v1/subjects')
		],
		{ item: 0 }
	);

	const label = subjectLabel(subjects);
	const hours = (list: { subject_id: string; hours: number }[]) =>
		formatSubjectHours(list.map((s) => ({ label: label(s.subject_id), hours: s.hours })));
	// Missing if that account is deleted.
	const owner = accounts.find((a) => a.id === student.created_by);
	// What is still running first, then the newest.
	const order = (a: { running: boolean; createdAt: string }, b: typeof a) =>
		Number(b.running) - Number(a.running) || b.createdAt.localeCompare(a.createdAt);
	return {
		student: {
			id: student.id,
			name: student.name,
			year: student.year,
			gender: student.gender,
			email: student.email ?? null,
			notes: student.admin_notes ?? '',
			createdAt: student.created_at,
			owner: owner
				? {
						id: owner.id,
						name: owner.name,
						list: listOf(owner.privileges),
						isSchool: owner.privileges === 'admin'
					}
				: null
		},
		requests: requests
			.filter((r) => r.student_id === student.id)
			.map((r) => ({
				id: r.id,
				subjects: hours(r.subjects),
				running: !r.closed,
				status: requestStatus({ state: requestState(r), placed: r.successful === true }),
				createdAt: r.created_at
			}))
			.sort(order),
		partnerships: partnerships
			.map((p) => ({
				id: p.id,
				tutor: p.member.name,
				subjects: hours(p.subjects),
				running: p.status === 'active',
				createdAt: p.created_at
			}))
			.sort(order),
		summary: summarize(student.id, requests, partnerships, label)
	};
};

export const actions: Actions = {
	delete: async ({ fetch, locals, params }) => {
		const { response } = await createApi(fetch, locals.token).DELETE(
			'/api/v1/students/{student_id}',
			{ params: { path: { student_id: params.id } } }
		);
		// Already gone is fine too.
		if (!response.ok && response.status !== 404) {
			error(502, `API answered ${response.status} when deleting a student`);
		}
		redirect(303, resolve('/(app)/admin/students'));
	}
};
