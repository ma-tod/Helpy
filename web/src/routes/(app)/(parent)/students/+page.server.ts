import { error } from '@sveltejs/kit';
import { fail, setError, superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import type { Gender } from '#lib/forms.js';
import { studentSchema } from '#lib/students/schema.js';
import { createApi } from '#lib/server/api/client.js';
import { loadAll, subjectLabel } from '#lib/server/api/load.js';
import { summarize } from '#lib/students/summary.js';
import type { Actions, PageServerLoad } from './$types';
import { isYearRefused } from '#lib/years.js';

const schema = zod4(studentSchema);

export const load: PageServerLoad = async ({ fetch, locals }) => {
	const api = createApi(fetch, locals.token);
	const [students, requests, partnerships, subjects] = await loadAll('students', [
		api.GET('/api/v1/students'),
		api.GET('/api/v1/requests', { params: { query: { own: true } } }),
		api.GET('/api/v1/partnerships'),
		api.GET('/api/v1/subjects')
	]);

	const label = subjectLabel(subjects);
	return {
		students: students.students
			.map(({ id, name, gender, year, email }) => ({
				id,
				name,
				gender,
				year,
				email,
				summary: summarize(id, requests.requests, partnerships.partnerships, label)
			}))
			.sort((a, b) => a.name.localeCompare(b.name)),
		form: await superValidate(schema)
	};
};

export const actions: Actions = {
	/** Adds a student (no `id`) or saves changes to one. */
	save: async ({ request, fetch, locals }) => {
		const form = await superValidate(request, schema);
		if (!form.valid) return fail(400, { form });

		const { id, name, gender, year, email, link_to_me } = form.data;
		const fields = { name, gender: gender as Gender, year: year as number };
		const api = createApi(fetch, locals.token);
		const {
			data,
			error: failure,
			response
		} = id
			? await api.PATCH('/api/v1/students/{student_id}', {
					params: { path: { student_id: id } },
					// Emptied removes the address.
					body: { ...fields, email: email || null }
				})
			: await api.POST('/api/v1/students', {
					body: { ...fields, email: email || null, link_to_me }
				});
		if (!data) {
			// The API checks email addresses more strictly; the form has checked everything else.
			if (isYearRefused(failure)) return setError(form, 'year', 'year_not_allowed');
			if (response.status === 422) return setError(form, 'email', 'email_invalid');
			if (response.status === 404) error(404, 'Student not found');
			error(502, `API answered ${response.status} when saving a student`);
		}
		return { form };
	},

	delete: async ({ request, fetch, locals }) => {
		const id = (await request.formData()).get('id');
		if (typeof id !== 'string' || !id) error(400, 'No student given');
		const { response } = await createApi(fetch, locals.token).DELETE(
			'/api/v1/students/{student_id}',
			{ params: { path: { student_id: id } } }
		);
		// Already gone (e.g. deleted in another tab) is fine too.
		if (!response.ok && response.status !== 404) {
			error(502, `API answered ${response.status} when deleting a student`);
		}
	}
};
