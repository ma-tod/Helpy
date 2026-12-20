import { error, redirect } from '@sveltejs/kit';
import { fail, message, setError, superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import { resolve } from '$app/paths';
import { HOURS_MIN, type Gender } from '#lib/forms.js';
import { requestSchema } from '#lib/requests/schema.js';
import { createApi } from '#lib/server/api/client.js';
import { loadAll, pickableSubjects } from '#lib/server/api/load.js';
import { studentSchema } from '#lib/students/schema.js';
import type { Actions, PageServerLoad } from './$types';

const schema = zod4(requestSchema);
const newStudentSchema = zod4(studentSchema);

export const load: PageServerLoad = async ({ fetch, locals }) => {
	const api = createApi(fetch, locals.token);
	const [{ students }, { accounts }, subjects] = await loadAll('request form', [
		api.GET('/api/v1/students'),
		api.GET('/api/v1/accounts'),
		api.GET('/api/v1/subjects')
	]);
	const names = new Map(accounts.map((a) => [a.id, a.name]));
	const initial = { student_id: '', subject_ids: [''], hours: [HOURS_MIN], public_info: '' };
	return {
		students: students.map(({ id, name, year, created_by }) => ({
			id,
			name,
			year,
			// Missing if that account is deleted.
			owner: names.get(created_by) ?? null
		})),
		subjects: pickableSubjects(subjects),
		form: await superValidate(initial, schema, { errors: false }),
		studentForm: await superValidate(newStudentSchema)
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
	/** Adds a student that isn't there yet and hands it back, for the dialog to pick. */
	student: async ({ request, fetch, locals }) => {
		const form = await superValidate(request, newStudentSchema);
		if (!form.valid) return fail(400, { form });

		const { name, gender, year, email } = form.data;
		const { data, response } = await createApi(fetch, locals.token).POST('/api/v1/students', {
			body: {
				name,
				gender: gender as Gender,
				year: year as number,
				email: email || null,
				link_to_me: false
			}
		});
		if (!data) {
			// The API checks email addresses more strictly; the form has checked everything else.
			if (response.status === 422) return setError(form, 'email', 'email_invalid');
			error(502, `API answered ${response.status} when adding a student`);
		}
		const student = { id: data.id, name, year: data.year, owner: locals.account?.name ?? null };
		return { form, student };
	}
};
