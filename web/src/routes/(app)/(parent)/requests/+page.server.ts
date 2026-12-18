import { error } from '@sveltejs/kit';
import { createApi } from '#lib/server/api/client.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ fetch, locals }) => {
	const api = createApi(fetch, locals.token);
	const [requests, students, subjects] = await Promise.all([
		api.GET('/api/v1/requests', { params: { query: { own: true } } }),
		api.GET('/api/v1/students'),
		api.GET('/api/v1/subjects')
	]);
	if (!requests.data || !students.data || !subjects.data) {
		error(502, 'API could not load the requests');
	}

	const studentsById = new Map(students.data.students.map((s) => [s.id, s]));
	const labels = new Map(subjects.data.map((s) => [s.id, s.label]));
	return {
		// Open ones first, newest first.
		requests: requests.data.requests
			.toSorted(
				(a, b) => Number(a.closed) - Number(b.closed) || b.created_at.localeCompare(a.created_at)
			)
			.map((r) => {
				const student = studentsById.get(r.student_id);
				return {
					id: r.id,
					student: { name: student?.name ?? '?', year: student?.year },
					subjects: r.subjects.map((s) => ({
						label: labels.get(s.subject_id) ?? '?',
						hours: s.hours
					})),
					public_info: r.public_info,
					closed: r.closed,
					successful: r.successful === true
				};
			})
	};
};
