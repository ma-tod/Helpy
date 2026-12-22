import { error, redirect } from '@sveltejs/kit';
import { fail, message, superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import { offerSchema } from '#lib/offers/schema.js';
import { createApi, type Api } from '#lib/server/api/client.js';
import { loadAll, subjectLabel } from '#lib/server/api/load.js';
import { offerRows, priceText, toOfferBody } from '#lib/offers/offer-form.js';
import type { Actions, PageServerLoad } from './$types';
import { requestStudent } from '#lib/requests/request-student.js';

const schema = zod4(offerSchema);

/** The request, its form rows and what the school allows; 404 if it can't be offered on. */
async function loadRequest(api: Api, id: string) {
	const [request, subjects, settings, offers] = await loadAll(
		'request',
		[
			api.GET('/api/v1/requests/{request_id}', { params: { path: { request_id: id } } }),
			api.GET('/api/v1/subjects'),
			api.GET('/api/v1/settings/public'),
			api.GET('/api/v1/offers', { params: { query: { request_id: id } } })
		],
		{ item: 0 }
	);
	if (request.is_own || request.closed) error(404, 'Request not found');

	const label = subjectLabel(subjects);
	return {
		request: {
			id: request.id,
			subjects: request.subjects.map((s) => ({
				id: s.subject_id,
				label: label(s.subject_id),
				hours: s.hours
			})),
			info: request.public_info,
			student: requestStudent(request)
		},
		rows: offerRows(request.subjects, label),
		allowHours: settings.allow_member_hours,
		allowPrice: settings.allow_member_price,
		hasOffer: offers.offers.some((o) => o.status === 'pending' || o.status === 'forwarded')
	};
}

export const load: PageServerLoad = async ({ fetch, locals, params }) => {
	const loaded = await loadRequest(createApi(fetch, locals.token), params.id);
	// One active offer per request: the existing one is on "My offers".
	if (loaded.hasOffer) redirect(303, '/my-offers');

	const { rows } = loaded;
	const initial = {
		row_ids: rows.map((r) => r.id),
		// With only one subject there is nothing to choose.
		subject_ids: rows.length === 1 ? [rows[0].id] : [],
		hours: rows.map((r) => r.max),
		price: priceText(locals.account!.price),
		additional_info: ''
	};
	return { ...loaded, form: await superValidate(initial, schema, { errors: false }) };
};

export const actions: Actions = {
	default: async ({ request, fetch, locals, params }) => {
		const form = await superValidate(request, schema);
		if (!form.valid) return fail(400, { form });

		const api = createApi(fetch, locals.token);
		const { allowHours, allowPrice } = await loadRequest(api, params.id);
		const { data, response } = await api.POST('/api/v1/offers', {
			body: { request_id: params.id, ...toOfferBody(form.data, { allowHours, allowPrice }) }
		});
		if (!data) {
			// Closed, hours taken by someone else, or the school changed its settings meanwhile.
			if ([404, 409, 422].includes(response.status)) {
				return message(form, 'changed', { status: 409 });
			}
			error(502, `API answered ${response.status} when making an offer`);
		}
		redirect(303, '/my-offers');
	}
};
