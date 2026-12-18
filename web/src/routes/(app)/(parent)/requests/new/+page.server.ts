import { error, redirect } from '@sveltejs/kit';
import { fail, message, superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import { HOURS_MIN } from '#lib/forms.js';
import { requestSchema } from '#lib/schemas.js';
import { createApi } from '#lib/server/api/client.js';
import type { Actions, PageServerLoad } from './$types';

const schema = zod4(requestSchema);

export const load: PageServerLoad = async ({ fetch, locals, url }) => {
	const api = createApi(fetch, locals.token);
	const [students, subjects] = await Promise.all([
		api.GET('/api/v1/students'),
		api.GET('/api/v1/subjects')
	]);
	if (!students.data || !subjects.data) error(502, 'API could not load the request form');

	const ownStudents = students.data.students
		.map(({ id, name, year }) => ({ id, name, year }))
		.sort((a, b) => a.name.localeCompare(b.name));
	// Coming from a student's card (?student=...), or the only student there is.
	const wanted = url.searchParams.get('student');
	const studentId =
		ownStudents.find((s) => s.id === wanted)?.id ??
		(ownStudents.length === 1 ? ownStudents[0].id : '');

	const initial = { student_id: studentId, subject_ids: [''], hours: [HOURS_MIN], public_info: '' };
	return {
		students: ownStudents,
		subjects: subjects.data
			.filter((s) => s.active)
			.map(({ id, label }) => ({ id, label }))
			.sort((a, b) => a.label.localeCompare(b.label)),
		form: await superValidate(initial, schema, { errors: false })
	};
};

export const actions: Actions = {
	default: async ({ request, fetch, locals }) => {
		const form = await superValidate(request, schema);
		if (!form.valid) return fail(400, { form });

		const { student_id, subject_ids, hours, public_info } = form.data;
		const { data, response } = await createApi(fetch, locals.token).POST('/api/v1/requests', {
			body: {
				student_id,
				subjects: subject_ids.map((subject_id, i) => ({ subject_id, hours: hours[i] })),
				public_info
			}
		});
		if (!data) {
			// The student was deleted or a subject turned off while the form was open.
			if (response.status === 404) return message(form, 'changed', { status: 409 });
			error(502, `API answered ${response.status} when creating a request`);
		}
		// "My requests" comes in the next step; until then back to the students.
		redirect(303, '/students');
	}
};
