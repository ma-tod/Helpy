import { redirect } from '@sveltejs/kit';
import { createApi, type Account, type Api } from '#lib/server/api/client.js';
import { loadAll, subjectLabel } from '#lib/server/api/load.js';
import { PARENT_ROLES } from '#lib/server/auth/guard.js';
import { loadForwardedOffers } from '#lib/offers/forwarded.server.js';
import { toPartnershipView } from '#lib/partnerships/partnership-view.js';
import { ACTIVE_OFFER, toMyOffer } from '#lib/offers/my-offer.js';
import { toReport } from '#lib/partnerships/report.js';
import { matchRequests, toOpenRequests } from '#lib/requests/open-requests.js';
import type { PageServerLoad } from './$types';

const newestFirst = (a: { createdAt: string }, b: { createdAt: string }) =>
	b.createdAt.localeCompare(a.createdAt);

async function loadMember(api: Api, account: Account) {
	const [requests, offers, partnerships, drafts, subjects] = await loadAll('overview', [
		api.GET('/api/v1/requests'),
		api.GET('/api/v1/offers'),
		api.GET('/api/v1/partnerships', { params: { query: { status: 'active' } } }),
		api.GET('/api/v1/partnership-drafts'),
		api.GET('/api/v1/subjects')
	]);
	const label = subjectLabel(subjects);
	const mySubjects = account.subjects ?? [];
	return {
		hasSubjects: mySubjects.length > 0,
		...matchRequests(toOpenRequests(requests.requests, offers.offers, label), mySubjects),
		offers: offers.offers
			.filter((o) => ACTIVE_OFFER.has(o.status))
			.map((o) => toMyOffer(o, label))
			.sort(newestFirst),
		partnerships: partnerships.partnerships
			.map((p) => toPartnershipView(p, label))
			.sort(newestFirst),
		reports: drafts.drafts
			.filter((d) => d.status === 'pending')
			.map((d) => toReport(d, label))
			.sort(newestFirst)
	};
}

export const load: PageServerLoad = async ({ fetch, locals }) => {
	const account = locals.account!;
	// Admins have their own overview.
	if (account.privileges === 'admin') redirect(303, '/admin');
	const api = createApi(fetch, locals.token);
	if (!PARENT_ROLES.includes(account.privileges)) {
		return { parent: null, member: await loadMember(api, account) };
	}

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
		member: null,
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
				.sort(newestFirst)
		}
	};
};
