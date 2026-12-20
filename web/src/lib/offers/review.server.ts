import { error, fail, type RequestEvent } from '@sveltejs/kit';
import { createApi } from '#lib/server/api/client.js';

/** What an admin does with an offer (`id` in the form). 409 if the offer or its request changed in the meantime. */
async function review(action: 'forward' | 'accept' | 'decline', event: RequestEvent) {
	const id = (await event.request.formData()).get('id');
	if (typeof id !== 'string' || !id) return fail(400, { changed: true });
	const api = createApi(event.fetch, event.locals.token);
	const path = { params: { path: { offer_id: id } } };
	const { response } =
		action === 'forward'
			? await api.POST('/api/v1/offers/{offer_id}/forward', path)
			: action === 'accept'
				? await api.POST('/api/v1/offers/{offer_id}/accept', path)
				: await api.POST('/api/v1/offers/{offer_id}/decline', path);
	if (response.ok) return { done: action };
	if ([404, 409, 422].includes(response.status)) return fail(409, { changed: true });
	error(502, `API answered ${response.status} when reviewing an offer`);
}

/** The form actions `offer-review.svelte` posts to. */
export const reviewActions = {
	forward: (event: RequestEvent) => review('forward', event),
	accept: (event: RequestEvent) => review('accept', event),
	decline: (event: RequestEvent) => review('decline', event)
};
