import { error, redirect } from '@sveltejs/kit';
import { fail, message, superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import { resolve } from '$app/paths';
import { ACTIVE_OFFER } from '#lib/offers/my-offer.js';
import { requestChanges, requestFormData } from '#lib/requests/request-form.js';
import { adminRequestEditSchema } from '#lib/requests/schema.js';
import { createApi } from '#lib/server/api/client.js';
import { loadAll, pickableSubjects } from '#lib/server/api/load.js';
import { withOwnSubjects } from '#lib/subject-rows.js';
import type { Actions, PageServerLoad } from './$types';

const schema = zod4(adminRequestEditSchema);

export const load: PageServerLoad = async ({ fetch, locals, params }) => {
	const api = createApi(fetch, locals.token);
	const [request, { students }, { offers }, subjects] = await loadAll(
		'request',
		[
			api.GET('/api/v1/requests/{request_id}', { params: { path: { request_id: params.id } } }),
			api.GET('/api/v1/students'),
			api.GET('/api/v1/offers', { params: { query: { request_id: params.id } } }),
			api.GET('/api/v1/subjects')
		],
		{ item: 0 }
	);
	return {
		id: request.id,
		closed: request.closed,
		studentName: students.find((s) => s.id === request.student_id)?.name ?? '?',
		runningOffers: offers.filter((o) => ACTIVE_OFFER.has(o.status)).length,
		subjects: withOwnSubjects(pickableSubjects(subjects), request.subjects, subjects),
		form: await superValidate(
			{ ...requestFormData(request), admin_notes: request.admin_notes ?? '' },
			schema,
			{ errors: false }
		)
	};
};

export const actions: Actions = {
	default: async ({ request, fetch, locals, params }) => {
		const api = createApi(fetch, locals.token);
		const path = { params: { path: { request_id: params.id } } };
		const [current] = await loadAll('request', [api.GET('/api/v1/requests/{request_id}', path)], {
			item: 0
		});
		const sent = await request.formData();
		// Once closed, the form only has the notes; everything else stays as it is.
		const onlyNotes = current.closed && !sent.has('subject_ids');
		const notes = sent.get('admin_notes');
		const form = await superValidate(
			onlyNotes
				? { ...requestFormData(current), admin_notes: typeof notes === 'string' ? notes : '' }
				: sent,
			schema
		);
		if (!form.valid) return fail(400, { form });
		if (current.closed && !onlyNotes) return message(form, 'closed', { status: 409 });

		const { response } = await api.PATCH('/api/v1/requests/{request_id}', {
			...path,
			body: { ...requestChanges(form.data, current), admin_notes: form.data.admin_notes }
		});
		if (!response.ok) {
			// A subject was turned off, or the request closed or changed in the meantime.
			if (response.status === 404 || response.status === 409) {
				return message(form, 'changed', { status: 409 });
			}
			error(502, `API answered ${response.status} when saving a request`);
		}
		redirect(303, resolve('/(app)/admin/requests/[id]', { id: params.id }));
	}
};
