import { createApi } from '#lib/server/api/client.js';
import { loadAll, subjectLabel } from '#lib/server/api/load.js';
import { offerTimeline } from '#lib/events.js';
import { changeOffer } from '#lib/offers/actions.server.js';
import { offerNotice, toMyOffer } from '#lib/offers/my-offer.js';
import type { Actions, PageServerLoad } from './$types';
import { requestStudent } from '#lib/requests/request-student.js';

export const load: PageServerLoad = async ({ fetch, locals, params }) => {
	const api = createApi(fetch, locals.token);
	const path = { params: { path: { offer_id: params.id } } };
	const [offer, events, partnerships, subjects] = await loadAll(
		'offer',
		[
			api.GET('/api/v1/offers/{offer_id}', path),
			api.GET('/api/v1/offers/{offer_id}/events', path),
			api.GET('/api/v1/partnerships'),
			api.GET('/api/v1/subjects')
		],
		{ item: 0 }
	);
	// Closed requests are only visible to their owner: then the card about the request is left out.
	const { data: request } = await api.GET('/api/v1/requests/{request_id}', {
		params: { path: { request_id: offer.request_id } }
	});

	const label = subjectLabel(subjects);
	return {
		offer: toMyOffer(offer, label, partnerships.partnerships),
		notice: offerNotice(offer.status, events.events),
		request: request
			? {
					subjects: request.subjects.map((s) => ({ label: label(s.subject_id), hours: s.hours })),
					info: request.public_info,
					student: requestStudent(request)
				}
			: null,
		timeline: offerTimeline(events.events, { subjectLabel: label, me: locals.account?.id ?? '' })
	};
};

export const actions: Actions = {
	withdraw: (event) => changeOffer('withdraw', event),
	resubmit: (event) => changeOffer('resubmit', event)
};
