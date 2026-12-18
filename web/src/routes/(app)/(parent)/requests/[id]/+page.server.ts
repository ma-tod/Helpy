import { error, redirect } from '@sveltejs/kit';
import { requestTimeline } from '#lib/events.js';
import { createApi } from '#lib/server/api/client.js';
import { loadForwardedOffers } from '#lib/server/offers.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ fetch, locals, params }) => {
	const api = createApi(fetch, locals.token);
	const path = { params: { path: { request_id: params.id } } };
	const [request, events, students, subjects] = await Promise.all([
		api.GET('/api/v1/requests/{request_id}', path),
		api.GET('/api/v1/requests/{request_id}/events', path),
		api.GET('/api/v1/students'),
		api.GET('/api/v1/subjects')
	]);
	// Someone else's request (403) is as unknown to a parent as a missing one; an invalid id is a 422.
	if ([403, 404, 422].includes(request.response.status)) error(404, 'Request not found');
	if (!request.data || !events.data || !students.data || !subjects.data) {
		error(502, 'API could not load the request');
	}

	const offers = request.data.closed ? [] : await loadForwardedOffers(api, params.id);
	const labels = new Map(subjects.data.map((s) => [s.id, s.label]));
	const subjectLabel = (id: string) => labels.get(id) ?? '?';
	const student = students.data.students.find((s) => s.id === request.data.student_id);
	return {
		request: {
			id: request.data.id,
			student: { name: student?.name ?? '?', year: student?.year },
			subjects: request.data.subjects.map((s) => ({
				label: subjectLabel(s.subject_id),
				hours: s.hours
			})),
			public_info: request.data.public_info,
			closed: request.data.closed,
			successful: request.data.successful === true
		},
		offersFrom: offers.map((o) => o.member.name),
		timeline: requestTimeline(events.data.events, {
			subjectLabel,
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
