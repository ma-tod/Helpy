import { error, redirect } from '@sveltejs/kit';
import { fail, message, superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import { HOURS_MAX, HOURS_MIN } from '#lib/forms.js';
import { requestEditSchema } from '#lib/schemas.js';
import { createApi } from '#lib/server/api/client.js';
import type { Actions, PageServerLoad } from './$types';

const schema = zod4(requestEditSchema);

export const load: PageServerLoad = async ({ fetch, locals, params }) => {
	const api = createApi(fetch, locals.token);
	const [request, students, subjects] = await Promise.all([
		api.GET('/api/v1/requests/{request_id}', { params: { path: { request_id: params.id } } }),
		api.GET('/api/v1/students'),
		api.GET('/api/v1/subjects')
	]);
	if ([403, 404, 422].includes(request.response.status)) error(404, 'Request not found');
	if (!request.data || !students.data || !subjects.data) {
		error(502, 'API could not load the request');
	}
	// Closed requests can't be changed any more.
	if (request.data.closed) redirect(303, `/requests/${params.id}`);

	const student = students.data.students.find((s) => s.id === request.data.student_id);
	// Forms only offer whole hours; an admin may have stored a fraction.
	const wholeHours = (h: number) => Math.min(HOURS_MAX, Math.max(HOURS_MIN, Math.round(h)));
	const initial = {
		subject_ids: request.data.subjects.map((s) => s.subject_id),
		hours: request.data.subjects.map((s) => wholeHours(s.hours)),
		public_info: request.data.public_info
	};
	return {
		id: request.data.id,
		studentName: student?.name ?? '?',
		subjects: subjects.data
			.filter((s) => s.active)
			.map(({ id, label }) => ({ id, label }))
			.sort((a, b) => a.label.localeCompare(b.label)),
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
