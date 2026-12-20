import { error, fail, redirect } from '@sveltejs/kit';
import { createApi } from '#lib/server/api/client.js';
import { loadForwardedOffers } from '#lib/offers/forwarded.server.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ fetch, locals }) => ({
	offers: await loadForwardedOffers(createApi(fetch, locals.token))
});

/** Accept or decline: both answer 409 if the offer or the request changed in the meantime. */
async function respond(
	action: 'accept' | 'decline',
	{ request, fetch, locals }: Parameters<Actions[string]>[0]
) {
	const offerId = (await request.formData()).get('id');
	if (typeof offerId !== 'string' || !offerId) return fail(400, { changed: true });
	const api = createApi(fetch, locals.token);
	const path = { params: { path: { offer_id: offerId } } };
	let response: Response;
	if (action === 'accept') {
		const accepted = await api.POST('/api/v1/offers/{offer_id}/accept', path);
		// Straight to the new partnership.
		if (accepted.data) redirect(303, `/partnerships/${accepted.data.partnership_id}`);
		response = accepted.response;
	} else {
		response = (await api.POST('/api/v1/offers/{offer_id}/decline', path)).response;
	}
	if (response.ok) return { done: action };
	// Gone, no longer forwarded, or the hours were taken by someone else.
	if ([404, 409, 422].includes(response.status)) return fail(409, { changed: true });
	error(502, `API answered ${response.status} when answering an offer`);
}

export const actions: Actions = {
	accept: (event) => respond('accept', event),
	decline: (event) => respond('decline', event)
};
