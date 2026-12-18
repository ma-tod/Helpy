import { error } from '@sveltejs/kit';
import { fail, setError, superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import type { Gender } from '#lib/forms.js';
import { studentSchema } from '#lib/schemas.js';
import { createApi } from '#lib/server/api/client.js';
import { summarize } from '#lib/students.js';
import type { Actions, PageServerLoad } from './$types';

const schema = zod4(studentSchema);

export const load: PageServerLoad = async ({ fetch, locals }) => {
	const api = createApi(fetch, locals.token);
	const [students, requests, partnerships, subjects] = await Promise.all([
		api.GET('/api/v1/students'),
		api.GET('/api/v1/requests', { params: { query: { own: true } } }),
		api.GET('/api/v1/partnerships'),
		api.GET('/api/v1/subjects')
	]);
	if (!students.data || !requests.data || !partnerships.data || !subjects.data) {
		error(502, 'API could not load the students');
	}

	const labels = new Map(subjects.data.map((s) => [s.id, s.label]));
	const subjectLabel = (id: string) => labels.get(id) ?? '?';
	return {
		students: students.data.students
			.map(({ id, name, gender, year, email }) => ({
				id,
				name,
				gender,
				year,
				email,
				summary: summarize(id, requests.data.requests, partnerships.data.partnerships, subjectLabel)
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
		const { data, response } = id
			? await api.PATCH('/api/v1/students/{student_id}', {
					params: { path: { student_id: id } },
					body: { ...fields, email: email || undefined }
				})
			: await api.POST('/api/v1/students', {
					body: { ...fields, email: email || null, link_to_me }
				});
		if (!data) {
			// The API checks email addresses more strictly; the form has checked everything else.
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
