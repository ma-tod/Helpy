import { createApi } from '#lib/server/api/client.js';
import { loadAll, subjectLabel } from '#lib/server/api/load.js';
import { reportTimeline } from '#lib/events.js';
import { toReport } from '#lib/partnerships/report.js';
import { withdrawReport } from '#lib/partnerships/report-actions.server.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ fetch, locals, params }) => {
	const api = createApi(fetch, locals.token);
	const path = { params: { path: { draft_id: params.id } } };
	const [draft, events, subjects] = await loadAll(
		'report',
		[
			api.GET('/api/v1/partnership-drafts/{draft_id}', path),
			api.GET('/api/v1/partnership-drafts/{draft_id}/events', path),
			api.GET('/api/v1/subjects')
		],
		{ item: 0 }
	);
	const label = subjectLabel(subjects);
	return {
		report: toReport(draft, label),
		timeline: reportTimeline(events.events, { subjectLabel: label, me: locals.account?.id ?? '' })
	};
};

export const actions: Actions = {
	withdraw: (event) => withdrawReport(event)
};
