import { redirect } from '@sveltejs/kit';
import { createApi } from '#lib/server/api/client.js';
import { loadAll, subjectLabel } from '#lib/server/api/load.js';
import { PARENT_ROLES } from '#lib/server/auth/guard.js';
import { loadForwardedOffers } from '#lib/offers/forwarded.server.js';
import { toPartnershipView } from '#lib/partnerships/partnership-view.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ fetch, locals }) => {
	const account = locals.account!;
	// Admins have their own overview.
	if (account.privileges === 'admin') redirect(303, '/admin');
	// Tutors get theirs with their screens.
	if (!PARENT_ROLES.includes(account.privileges)) return { parent: null };

	const api = createApi(fetch, locals.token);
	const [offers, [requests, students, partnerships, subjects]] = await Promise.all([
		loadForwardedOffers(api),
		loadAll('overview', [
			api.GET('/api/v1/requests', { params: { query: { own: true } } }),
			api.GET('/api/v1/students'),
			api.GET('/api/v1/partnerships', { params: { query: { status: 'active' } } }),
			api.GET('/api/v1/subjects')
		])
	]);

	const label = subjectLabel(subjects);
	const studentNames = new Map(students.students.map((s) => [s.id, s.name]));
	return {
		parent: {
			offers,
			openRequests: requests.requests
				.filter((r) => !r.closed)
				.toSorted((a, b) => b.created_at.localeCompare(a.created_at))
				.map((r) => ({
					id: r.id,
					student: studentNames.get(r.student_id) ?? '?',
					subjects: r.subjects.map((s) => ({ label: label(s.subject_id), hours: s.hours }))
				})),
			students: students.students
				.map(({ id, name, year }) => ({ id, name, year }))
				.sort((a, b) => a.name.localeCompare(b.name)),
			partnerships: partnerships.partnerships
				.map((p) => toPartnershipView(p, label))
				.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
		}
	};
};
