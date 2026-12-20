import { error, redirect } from '@sveltejs/kit';
import { fail, message, superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import { resolve } from '$app/paths';
import { HOURS_MIN } from '#lib/forms.js';
import { requestSchema } from '#lib/requests/schema.js';
import { createApi } from '#lib/server/api/client.js';
import { loadAll, pickableSubjects } from '#lib/server/api/load.js';
import {
	addStudent,
	newStudentForm,
	pickableStudents
} from '#lib/students/student-picker.server.js';
import type { Actions, PageServerLoad } from './$types';

const schema = zod4(requestSchema);

export const load: PageServerLoad = async ({ fetch, locals }) => {
	const api = createApi(fetch, locals.token);
	const [{ students }, { accounts }, subjects] = await loadAll('request form', [
		api.GET('/api/v1/students'),
		api.GET('/api/v1/accounts'),
		api.GET('/api/v1/subjects')
	]);
	const initial = { student_id: '', subject_ids: [''], hours: [HOURS_MIN], public_info: '' };
	return {
		students: pickableStudents(students, accounts),
		subjects: pickableSubjects(subjects),
		form: await superValidate(initial, schema, { errors: false }),
		studentForm: await newStudentForm()
	};
};

export const actions: Actions = {
	create: async ({ request, fetch, locals }) => {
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
		// There it can be published.
		redirect(303, resolve('/(app)/admin/requests/[id]', { id: data.id }));
	},
	student: addStudent
};
