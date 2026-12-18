import { error, redirect } from '@sveltejs/kit';
import { requestTimeline } from '#lib/events.js';
import { createApi } from '#lib/server/api/client.js';
import { loadAll, subjectLabel } from '#lib/server/api/load.js';
import { loadForwardedOffers } from '#lib/offers/forwarded.server.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ fetch, locals, params }) => {
	const api = createApi(fetch, locals.token);
	const path = { params: { path: { request_id: params.id } } };
	const [request, events, students, subjects] = await loadAll(
		'request',
		[
			api.GET('/api/v1/requests/{request_id}', path),
			api.GET('/api/v1/requests/{request_id}/events', path),
			api.GET('/api/v1/students'),
			api.GET('/api/v1/subjects')
		],
		{ item: 0 }
	);

	const offers = request.closed ? [] : await loadForwardedOffers(api, params.id);
	const label = subjectLabel(subjects);
	const student = students.students.find((s) => s.id === request.student_id);
	return {
		request: {
			id: request.id,
			student: { name: student?.name ?? '?', year: student?.year },
			subjects: request.subjects.map((s) => ({
				label: label(s.subject_id),
				hours: s.hours
			})),
			public_info: request.public_info,
			closed: request.closed,
			successful: request.successful === true
		},
		offersFrom: offers.map((o) => o.member.name),
		timeline: requestTimeline(events.events, {
			subjectLabel: label,
			me: locals.account?.id ?? ''
		})
	};
};

export const actions: Actions = {
	delete: async ({ fetch, locals, params }) => {
		const { response } = await createApi(fetch, locals.token).DELETE(
			'/api/v1/requests/{request_id}',
			{ params: { path: { request_id: params.id } } }
		);
		// Already gone is fine too.
		if (!response.ok && response.status !== 404) {
			error(502, `API answered ${response.status} when deleting a request`);
		}
		redirect(303, '/requests');
	}
};
