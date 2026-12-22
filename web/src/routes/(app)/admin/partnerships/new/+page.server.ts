import { error, redirect } from '@sveltejs/kit';
import { fail, message, superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import { resolve } from '$app/paths';
import { HOURS_MIN } from '#lib/forms.js';
import { partnershipSchema } from '#lib/partnerships/schema.js';
import { createApi } from '#lib/server/api/client.js';
import { loadAll, pickableSubjects, subjectLabel } from '#lib/server/api/load.js';
import {
	addStudent,
	newStudentForm,
	pickableStudents
} from '#lib/students/student-picker.server.js';
import type { Actions, PageServerLoad } from './$types';

const schema = zod4(partnershipSchema);

export const load: PageServerLoad = async ({ fetch, locals }) => {
	const api = createApi(fetch, locals.token);
	const [{ students }, { accounts }, subjects] = await loadAll('partnership form', [
		api.GET('/api/v1/students'),
		api.GET('/api/v1/accounts'),
		api.GET('/api/v1/subjects')
	]);
	const label = subjectLabel(subjects);
	const initial = { student_id: '', member_id: '', subject_ids: [''], hours: [HOURS_MIN] };
	return {
		students: pickableStudents(students, accounts),
		// The API only takes approved ones.
		tutors: accounts
			.filter((a) => a.privileges === 'member' && a.approval_status === 'approved')
			.map((a) => ({
				id: a.id,
				name: a.name,
				year: a.year ?? null,
				subjects: (a.subjects ?? []).map(label).sort((x, y) => x.localeCompare(y))
			})),
		subjects: pickableSubjects(subjects),
		form: await superValidate(initial, schema, { errors: false }),
		studentForm: await newStudentForm()
	};
};

export const actions: Actions = {
	create: async ({ request, fetch, locals }) => {
		const form = await superValidate(request, schema);
		if (!form.valid) return fail(400, { form });

		const { student_id, member_id, subject_ids, hours } = form.data;
		const { data, response } = await createApi(fetch, locals.token).POST('/api/v1/partnerships', {
			body: {
				student_id,
				member_id,
				subjects: subject_ids.map((subject_id, i) => ({ subject_id, hours: hours[i] })),
				// The text for the tutor's mail comes with step 4 of the email plan.
				member_message: ''
			}
		});
		if (!data) {
			// The student or tutor was deleted or a subject turned off while the form was open.
			if (response.status === 404) return message(form, 'changed', { status: 409 });
			error(502, `API answered ${response.status} when creating a partnership`);
		}
		redirect(303, resolve('/(app)/admin/partnerships/[id]', { id: data.id }));
	},
	student: addStudent
};
