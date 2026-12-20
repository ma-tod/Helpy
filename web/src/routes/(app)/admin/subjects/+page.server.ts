import { error, fail as kitFail } from '@sveltejs/kit';
import { fail, setError, superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import { createApi } from '#lib/server/api/client.js';
import { loadAll } from '#lib/server/api/load.js';
import { subjectSchema } from '#lib/subjects/schema.js';
import { labelProblem, subjectList } from '#lib/subjects/subject-list.js';
import type { Actions, PageServerLoad } from './$types';

const schema = zod4(subjectSchema);

export const load: PageServerLoad = async ({ fetch, locals }) => {
	const api = createApi(fetch, locals.token);
	const [subjects, { requests }, { accounts }] = await loadAll('subjects', [
		api.GET('/api/v1/subjects'),
		api.GET('/api/v1/requests'),
		api.GET('/api/v1/accounts')
	]);
	return {
		subjects: subjectList(subjects, requests, accounts),
		newForm: await superValidate(schema, { id: 'new-subject' }),
		renameForm: await superValidate(schema, { id: 'rename-subject' })
	};
};

export const actions: Actions = {
	/** Adds a subject (no `id`) or renames one. */
	save: async ({ request, fetch, locals }) => {
		const form = await superValidate(request, schema);
		if (!form.valid) return fail(400, { form });

		const api = createApi(fetch, locals.token);
		const { id, label } = form.data;
		const [subjects] = await loadAll('subjects', [api.GET('/api/v1/subjects')]);
		const problem = labelProblem(label, id, subjects);
		if (problem) return setError(form, 'label', problem);

		const { response } = id
			? await api.PATCH('/api/v1/subjects/{subject_id}', {
					params: { path: { subject_id: id } },
					body: { label }
				})
			: await api.POST('/api/v1/subjects', { body: { label } });
		if (!response.ok) error(502, `API answered ${response.status} when saving a subject`);
		return { form };
	},
	/** Turns a subject on or off. */
	toggle: async ({ request, fetch, locals }) => {
		const data = await request.formData();
		const id = data.get('id');
		if (typeof id !== 'string' || !id) return kitFail(400);
		const { response } = await createApi(fetch, locals.token).PATCH(
			'/api/v1/subjects/{subject_id}',
			{ params: { path: { subject_id: id } }, body: { active: data.get('active') === 'true' } }
		);
		if (!response.ok) error(502, `API answered ${response.status} when changing a subject`);
	}
};
