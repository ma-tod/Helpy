import { partnershipTimeline } from '#lib/events.js';
import { endPartnership, endPartnershipForm } from '#lib/partnerships/end.server.js';
import { createApi } from '#lib/server/api/client.js';
import { loadAll, subjectLabel } from '#lib/server/api/load.js';
import { toPartnershipView } from '#lib/partnerships/partnership-view.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ fetch, locals, params }) => {
	const api = createApi(fetch, locals.token);
	const path = { params: { path: { partnership_id: params.id } } };
	const [partnership, events, subjects] = await loadAll(
		'partnership',
		[
			api.GET('/api/v1/partnerships/{partnership_id}', path),
			api.GET('/api/v1/partnerships/{partnership_id}/events', path),
			api.GET('/api/v1/subjects')
		],
		{ item: 0 }
	);

	const label = subjectLabel(subjects);
	return {
		// Tutors see the student and family, parents the tutor.
		asTutor: locals.account?.privileges === 'member',
		partnership: toPartnershipView(partnership, label),
		timeline: partnershipTimeline(events.events, {
			subjectLabel: label,
			me: locals.account?.id ?? ''
		}),
		form: await endPartnershipForm()
	};
};

export const actions: Actions = {
	end: (event) => endPartnership(event, event.params.id, `/partnerships/${event.params.id}`)
};
