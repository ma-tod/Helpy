import { error, redirect } from '@sveltejs/kit';
import { createApi } from '#lib/server/api/client.js';
import { PARENT_ROLES } from '#lib/server/guard.js';
import { loadForwardedOffers } from '#lib/server/offers.js';
import { toPartnershipView } from '#lib/server/partnerships.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ fetch, locals }) => {
	const account = locals.account!;
	// Admins have their own overview.
	if (account.privileges === 'admin') redirect(303, '/admin');
	// Tutors get theirs with their screens.
	if (!PARENT_ROLES.includes(account.privileges)) return { parent: null };

	const api = createApi(fetch, locals.token);
	const [offers, requests, students, partnerships, subjects] = await Promise.all([
		loadForwardedOffers(api),
		api.GET('/api/v1/requests', { params: { query: { own: true } } }),
		api.GET('/api/v1/students'),
		api.GET('/api/v1/partnerships', { params: { query: { status: 'active' } } }),
		api.GET('/api/v1/subjects')
	]);
	if (!requests.data || !students.data || !partnerships.data || !subjects.data) {
		error(502, 'API could not load the overview');
	}

	const labels = new Map(subjects.data.map((s) => [s.id, s.label]));
	const subjectLabel = (id: string) => labels.get(id) ?? '?';
	const studentNames = new Map(students.data.students.map((s) => [s.id, s.name]));
	return {
		parent: {
			offers,
			openRequests: requests.data.requests
				.filter((r) => !r.closed)
				.toSorted((a, b) => b.created_at.localeCompare(a.created_at))
				.map((r) => ({
					id: r.id,
					student: studentNames.get(r.student_id) ?? '?',
					subjects: r.subjects.map((s) => ({ label: subjectLabel(s.subject_id), hours: s.hours }))
				})),
			students: students.data.students
				.map(({ id, name, year }) => ({ id, name, year }))
				.sort((a, b) => a.name.localeCompare(b.name)),
			partnerships: partnerships.data.partnerships
				.map((p) => toPartnershipView(p, subjectLabel))
				.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
		}
	};
};
