import { error, redirect } from '@sveltejs/kit';
import { fail, message, superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import { requestChanges, requestFormData } from '#lib/requests/request-form.js';
import { requestEditSchema } from '#lib/requests/schema.js';
import { createApi } from '#lib/server/api/client.js';
import { loadAll, pickableSubjects } from '#lib/server/api/load.js';
import { withOwnSubjects } from '#lib/subject-rows.js';
import type { Actions, PageServerLoad } from './$types';

const schema = zod4(requestEditSchema);

export const load: PageServerLoad = async ({ fetch, locals, params }) => {
	const api = createApi(fetch, locals.token);
	const [request, students, subjects] = await loadAll(
		'request',
		[
			api.GET('/api/v1/requests/{request_id}', { params: { path: { request_id: params.id } } }),
			api.GET('/api/v1/students'),
			api.GET('/api/v1/subjects')
		],
		{ item: 0 }
	);
	// Closed requests can't be changed any more.
	if (request.closed) redirect(303, `/requests/${params.id}`);

	const student = students.students.find((s) => s.id === request.student_id);
	return {
		id: request.id,
		studentName: student?.name ?? '?',
		subjects: withOwnSubjects(pickableSubjects(subjects), request.subjects, subjects),
		form: await superValidate(requestFormData(request), schema, { errors: false })
	};
};

export const actions: Actions = {
	default: async ({ request, fetch, locals, params }) => {
		const form = await superValidate(request, schema);
		if (!form.valid) return fail(400, { form });

		const api = createApi(fetch, locals.token);
		const path = { params: { path: { request_id: params.id } } };
		const [current] = await loadAll('request', [api.GET('/api/v1/requests/{request_id}', path)], {
			item: 0
		});
		const { data, response } = await api.PATCH('/api/v1/requests/{request_id}', {
			...path,
			body: requestChanges(form.data, current)
		});
		if (!data) {
			// A subject was turned off, or the request closed or changed in the meantime.
			if (response.status === 404 || response.status === 409) {
				return message(form, 'changed', { status: 409 });
			}
			error(502, `API answered ${response.status} when saving a request`);
		}
		redirect(303, `/requests/${params.id}`);
	}
};
