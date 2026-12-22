import { error, fail, redirect, type RequestEvent } from '@sveltejs/kit';
import { listOf } from '#lib/account/account-list.js';
import { requestTimeline } from '#lib/events.js';
import { ACTIVE_OFFER } from '#lib/offers/my-offer.js';
import { byUrgency, toReviewOffer, toReviewRequest } from '#lib/offers/review.js';
import { reviewActions } from '#lib/offers/review.server.js';
import { requestState } from '#lib/requests/request-list.js';
import { createApi } from '#lib/server/api/client.js';
import { loadAll, subjectLabel } from '#lib/server/api/load.js';
import type { Actions, PageServerLoad, RouteParams } from './$types';

export const load: PageServerLoad = async ({ fetch, locals, params }) => {
	const api = createApi(fetch, locals.token);
	const path = { params: { path: { request_id: params.id } } };
	const [request, { events }, { students }, { accounts }, { offers }, subjects] = await loadAll(
		'request',
		[
			api.GET('/api/v1/requests/{request_id}', path),
			api.GET('/api/v1/requests/{request_id}/events', path),
			api.GET('/api/v1/students'),
			api.GET('/api/v1/accounts'),
			api.GET('/api/v1/offers', { params: { query: { request_id: params.id } } }),
			api.GET('/api/v1/subjects')
		],
		{ item: 0 }
	);

	const label = subjectLabel(subjects);
	const student = students.find((s) => s.id === request.student_id);
	// Missing if that account is deleted.
	const owner = accounts.find((a) => a.id === request.created_by);
	return {
		request: {
			id: request.id,
			state: requestState(request),
			placed: request.successful === true,
			student: {
				id: student?.id ?? null,
				name: student?.name ?? '?',
				year: student?.year ?? null
			},
			owner: owner ? { id: owner.id, name: owner.name, list: listOf(owner.privileges) } : null,
			subjects: request.subjects.map((s) => ({ label: label(s.subject_id), hours: s.hours })),
			info: request.public_info,
			notes: request.admin_notes ?? '',
			createdAt: request.created_at
		},
		runningOffers: offers.filter((o) => ACTIVE_OFFER.has(o.status)).length,
		offers: offers.map((o) => toReviewOffer(o, label)).sort(byUrgency),
		reviewRequest: toReviewRequest(request, students, accounts, label),
		timeline: requestTimeline(events, {
			subjectLabel: label,
			me: locals.account?.id ?? '',
			names: new Map(accounts.map((a) => [a.id, a.name]))
		})
	};
};

/** 404/409: someone else deleted, closed or changed the request in the meantime. */
function done(response: Response, doing: string) {
	if (response.ok) return { done: true };
	if ([404, 409].includes(response.status)) return fail(409, { changed: true });
	error(502, `API answered ${response.status} when ${doing} a request`);
}

async function setVisibility(
	{ fetch, locals, params }: RequestEvent<RouteParams>,
	visibility_status: 'hidden' | 'public'
) {
	const { response } = await createApi(fetch, locals.token).PATCH('/api/v1/requests/{request_id}', {
		params: { path: { request_id: params.id } },
		body: { visibility_status }
	});
	return done(response, 'publishing or hiding');
}

export const actions: Actions = {
	...reviewActions,
	publish: (event) => setVisibility(event, 'public'),
	hide: (event) => setVisibility(event, 'hidden'),
	remind: async ({ fetch, locals, params }) => {
		const { response } = await createApi(fetch, locals.token).POST(
			'/api/v1/requests/{request_id}/remind',
			{ params: { path: { request_id: params.id } } }
		);
		return done(response, 'reminding tutors about');
	},
	close: async ({ request, fetch, locals, params }) => {
		const successful = (await request.formData()).get('successful');
		if (successful !== 'yes' && successful !== 'no') error(400, 'Placed or not?');
		const { response } = await createApi(fetch, locals.token).POST(
			'/api/v1/requests/{request_id}/close',
			{
				params: { path: { request_id: params.id } },
				body: { successful: successful === 'yes' }
			}
		);
		return done(response, 'closing');
	},
	delete: async ({ fetch, locals, params }) => {
		const { response } = await createApi(fetch, locals.token).DELETE(
			'/api/v1/requests/{request_id}',
			{ params: { path: { request_id: params.id } } }
		);
		// Already gone is fine too.
		if (!response.ok && response.status !== 404) {
			error(502, `API answered ${response.status} when deleting a request`);
		}
		redirect(303, '/admin/requests');
	}
};
