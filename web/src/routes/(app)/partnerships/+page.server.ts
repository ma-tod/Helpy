import { createApi } from '#lib/server/api/client.js';
import { loadAll, subjectLabel } from '#lib/server/api/load.js';
import { toReport } from '#lib/partnerships/report.js';
import { toPartnershipView } from '#lib/partnerships/partnership-view.js';
import type { PageServerLoad } from './$types';

export type PartnershipTab = 'active' | 'reported' | 'ended';

export const load: PageServerLoad = async ({ fetch, locals, url }) => {
	const api = createApi(fetch, locals.token);
	// Tutors see the student and family, parents the tutor; only tutors report partnerships.
	const asTutor = locals.account?.privileges === 'member';
	const tab: PartnershipTab = url.searchParams.has('ended')
		? 'ended'
		: asTutor && url.searchParams.has('reported')
			? 'reported'
			: 'active';
	const [partnerships, subjects, drafts] = await loadAll('partnerships', [
		api.GET('/api/v1/partnerships', {
			params: { query: { status: tab === 'ended' ? 'ended' : 'active' } }
		}),
		api.GET('/api/v1/subjects'),
		asTutor
			? api.GET('/api/v1/partnership-drafts')
			: Promise.resolve({ data: { drafts: [] }, response: new Response() })
	]);

	const label = subjectLabel(subjects);
	// Accepted reports are partnerships now: only the others are listed. Waiting ones first, then newest first.
	const reports = drafts.drafts
		.filter((d) => d.status !== 'accepted')
		.map((d) => toReport(d, label))
		.sort(
			(a, b) =>
				Number(b.status === 'pending') - Number(a.status === 'pending') ||
				b.createdAt.localeCompare(a.createdAt)
		);
	return {
		asTutor,
		tab,
		reports: tab === 'reported' ? reports : [],
		waitingReports: reports.filter((r) => r.status === 'pending').length,
		// Newest first: recently ended / recently started on top.
		partnerships:
			tab === 'reported'
				? []
				: partnerships.partnerships
						.map((p) => toPartnershipView(p, label))
						.sort((a, b) => (b.endedAt ?? b.createdAt).localeCompare(a.endedAt ?? a.createdAt))
	};
};
