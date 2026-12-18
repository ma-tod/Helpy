import { error, redirect } from '@sveltejs/kit';
import { fail, message, superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import { HOURS_MAX, HOURS_MIN } from '#lib/forms.js';
import { requestEditSchema } from '#lib/requests/schema.js';
import { createApi } from '#lib/server/api/client.js';
import { loadAll, pickableSubjects } from '#lib/server/api/load.js';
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
	// Forms only offer whole hours; an admin may have stored a fraction.
	const wholeHours = (h: number) => Math.min(HOURS_MAX, Math.max(HOURS_MIN, Math.round(h)));
	const initial = {
		subject_ids: request.subjects.map((s) => s.subject_id),
		hours: request.subjects.map((s) => wholeHours(s.hours)),
		public_info: request.public_info
	};
	return {
		id: request.id,
		studentName: student?.name ?? '?',
		subjects: pickableSubjects(subjects),
		form: await superValidate(initial, schema, { errors: false })
	};
};

export const actions: Actions = {
	default: async ({ request, fetch, locals, params }) => {
		const form = await superValidate(request, schema);
		if (!form.valid) return fail(400, { form });

		const { subject_ids, hours, public_info } = form.data;
		const { data, response } = await createApi(fetch, locals.token).PATCH(
			'/api/v1/requests/{request_id}',
			{
				params: { path: { request_id: params.id } },
				body: {
					subjects: subject_ids.map((subject_id, i) => ({ subject_id, hours: hours[i] })),
					public_info
				}
			}
		);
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
