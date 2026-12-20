import { error, redirect } from '@sveltejs/kit';
import { fail, setError, superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import { resolve } from '$app/paths';
import type { Gender } from '#lib/forms.js';
import { createApi, type Api } from '#lib/server/api/client.js';
import { loadAll } from '#lib/server/api/load.js';
import { adminStudentSchema } from '#lib/students/schema.js';
import type { Actions, PageServerLoad } from './$types';

const schema = zod4(adminStudentSchema);

async function loadStudent(api: Api, id: string) {
	const [student] = await loadAll(
		'student',
		[api.GET('/api/v1/students/{student_id}', { params: { path: { student_id: id } } })],
		{ item: 0 }
	);
	return student;
}

export const load: PageServerLoad = async ({ fetch, locals, params }) => {
	const student = await loadStudent(createApi(fetch, locals.token), params.id);
	const { id, name, gender, year, email, admin_notes } = student;
	return {
		id,
		name,
		form: await superValidate(
			{ id, name, gender, year, email: email ?? '', admin_notes: admin_notes ?? '' },
			schema,
			{ errors: false }
		)
	};
};

export const actions: Actions = {
	default: async ({ request, fetch, locals, params }) => {
		const form = await superValidate(request, schema);
		if (!form.valid) return fail(400, { form });

		const api = createApi(fetch, locals.token);
		const { name, gender, year, email, admin_notes } = form.data;
		// The API would keep the old address and still answer that all went well.
		if (!email && (await loadStudent(api, params.id)).email) {
			return setError(form, 'email', 'email_not_removable');
		}
		const { response } = await api.PATCH('/api/v1/students/{student_id}', {
			params: { path: { student_id: params.id } },
			body: {
				name,
				gender: gender as Gender,
				year: year as number,
				email: email || undefined,
				admin_notes
			}
		});
		if (!response.ok) {
			// The API checks email addresses more strictly; the form has checked everything else.
			if (response.status === 422) return setError(form, 'email', 'email_invalid');
			if (response.status === 404) error(404, 'Student not found');
			error(502, `API answered ${response.status} when changing a student`);
		}
		redirect(303, resolve('/(app)/admin/students/[id]', { id: params.id }));
	}
};
