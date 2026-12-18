import { error, redirect } from '@sveltejs/kit';
import { fail, message, superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import { offerSchema } from '#lib/offers/schema.js';
import { createApi, type Api } from '#lib/server/api/client.js';
import { loadAll, subjectLabel } from '#lib/server/api/load.js';
import { offerRows, priceText, toOfferBody } from '#lib/offers/offer-form.js';
import type { Actions, PageServerLoad } from './$types';

const schema = zod4(offerSchema);

/** The offer with its request's rows; only pending offers can be changed (else back to the detail page). */
async function loadOffer(api: Api, id: string) {
	const path = { params: { path: { offer_id: id } } };
	const [offer, subjects, settings] = await loadAll(
		'offer',
		[
			api.GET('/api/v1/offers/{offer_id}', path),
			api.GET('/api/v1/subjects'),
			api.GET('/api/v1/settings/public')
		],
		{ item: 0 }
	);
	if (offer.status !== 'pending') redirect(303, `/my-offers/${id}`);
	const { data: request } = await api.GET('/api/v1/requests/{request_id}', {
		params: { path: { request_id: offer.request_id } }
	});
	// The request was closed meanwhile: nothing left to offer on.
	if (!request || request.closed) redirect(303, `/my-offers/${id}`);

	return {
		offer,
		rows: offerRows(request.subjects, subjectLabel(subjects)),
		allowHours: settings.allow_member_hours,
		allowPrice: settings.allow_member_price
	};
}

export const load: PageServerLoad = async ({ fetch, locals, params }) => {
	const { offer, ...loaded } = await loadOffer(createApi(fetch, locals.token), params.id);
	const offered = new Map(offer.subjects.map((s) => [s.subject_id, s.hours]));
	const initial = {
		row_ids: loaded.rows.map((r) => r.id),
		subject_ids: loaded.rows.filter((r) => offered.has(r.id)).map((r) => r.id),
		hours: loaded.rows.map((r) => Math.min(r.max, Math.round(offered.get(r.id) ?? r.max))),
		price: priceText(offer.price),
		additional_info: offer.additional_info
	};
	return { ...loaded, id: offer.id, form: await superValidate(initial, schema, { errors: false }) };
};

export const actions: Actions = {
	default: async ({ request, fetch, locals, params }) => {
		const form = await superValidate(request, schema);
		if (!form.valid) return fail(400, { form });

		const api = createApi(fetch, locals.token);
		const { allowHours, allowPrice } = await loadOffer(api, params.id);
		const { response } = await api.PATCH('/api/v1/offers/{offer_id}', {
			params: { path: { offer_id: params.id } },
			body: toOfferBody(form.data, { allowHours, allowPrice })
		});
		if (!response.ok) {
			// Forwarded or decided meanwhile, or the hours were taken by someone else.
			if ([404, 409, 422].includes(response.status)) {
				return message(form, 'changed', { status: 409 });
			}
			error(502, `API answered ${response.status} when changing an offer`);
		}
		redirect(303, `/my-offers/${params.id}`);
	}
};
