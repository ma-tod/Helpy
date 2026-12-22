import { error, fail, type RequestEvent } from '@sveltejs/kit';
import { MEMBER_MESSAGE_MAX } from '#lib/forms.js';
import { createApi } from '#lib/server/api/client.js';

/**
 * What an admin does with an offer (`id` in the form, for forwarding and accepting an optional `member_message`).
 * 409 if the offer or its request changed in the meantime.
 */
async function review(action: 'forward' | 'accept' | 'decline', event: RequestEvent) {
	const form = await event.request.formData();
	const id = form.get('id');
	if (typeof id !== 'string' || !id) return fail(400, { changed: true });
	const text = form.get('member_message');
	const member_message = (typeof text === 'string' ? text : '').trim().slice(0, MEMBER_MESSAGE_MAX);
	const api = createApi(event.fetch, event.locals.token);
	const path = { params: { path: { offer_id: id } } };
	const { response } =
		action === 'forward'
			? await api.POST('/api/v1/offers/{offer_id}/forward', { ...path, body: { member_message } })
			: action === 'accept'
				? await api.POST('/api/v1/offers/{offer_id}/accept', { ...path, body: { member_message } })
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
