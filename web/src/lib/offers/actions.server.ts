import { error, fail, type RequestEvent } from '@sveltejs/kit';
import { createApi } from '#lib/server/api/client.js';

/**
 * Withdraw or resubmit the tutor's own offer (`id` in the form). Both answer 409 if the offer or the request
 * changed meanwhile (resubmitting also when nothing of the request is left).
 */
export async function changeOffer(action: 'withdraw' | 'resubmit', event: RequestEvent) {
	const id = (await event.request.formData()).get('id');
	if (typeof id !== 'string' || !id) return fail(400, { changed: true });
	const api = createApi(event.fetch, event.locals.token);
	const path = { params: { path: { offer_id: id } } };
	const { response } =
		action === 'withdraw'
			? await api.POST('/api/v1/offers/{offer_id}/withdraw', path)
			: await api.POST('/api/v1/offers/{offer_id}/resubmit', path);
	if (response.ok) return { done: action };
	if ([404, 409, 422].includes(response.status)) return fail(409, { changed: true });
	error(502, `API answered ${response.status} when changing an offer`);
}
