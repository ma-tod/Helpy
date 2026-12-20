import { error, redirect } from '@sveltejs/kit';
import { fail, message, superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import { resolve } from '$app/paths';
import { partnershipSubjectsSchema } from '#lib/partnerships/schema.js';
import { createApi } from '#lib/server/api/client.js';
import { loadAll, pickableSubjects } from '#lib/server/api/load.js';
import { changedSubjects, toSubjectRows, withOwnSubjects } from '#lib/subject-rows.js';
import type { Actions, PageServerLoad } from './$types';

const schema = zod4(partnershipSubjectsSchema);
const detailPage = (id: string) => resolve('/(app)/admin/partnerships/[id]', { id });

export const load: PageServerLoad = async ({ fetch, locals, params }) => {
	const api = createApi(fetch, locals.token);
	const [partnership, subjects] = await loadAll(
		'partnership',
		[
			api.GET('/api/v1/partnerships/{partnership_id}', {
				params: { path: { partnership_id: params.id } }
			}),
			api.GET('/api/v1/subjects')
		],
		{ item: 0 }
	);
	// Ended ones can't be changed any more.
	if (partnership.status !== 'active') redirect(303, detailPage(params.id));
	return {
		id: partnership.id,
		student: partnership.student.name,
		member: partnership.member.name,
		subjects: withOwnSubjects(pickableSubjects(subjects), partnership.subjects, subjects),
		form: await superValidate(toSubjectRows(partnership.subjects), schema, { errors: false })
	};
};

export const actions: Actions = {
	default: async ({ request, fetch, locals, params }) => {
		const form = await superValidate(request, schema);
		if (!form.valid) return fail(400, { form });

		const api = createApi(fetch, locals.token);
		const path = { params: { path: { partnership_id: params.id } } };
		const [current] = await loadAll(
			'partnership',
			[api.GET('/api/v1/partnerships/{partnership_id}', path)],
			{ item: 0 }
		);
		const subjects = changedSubjects(form.data, current.subjects);
		if (subjects) {
			const { response } = await api.PATCH('/api/v1/partnerships/{partnership_id}', {
				...path,
				body: { subjects }
			});
			if (!response.ok) {
				// A subject was turned off, or the partnership ended in the meantime.
				if (response.status === 404 || response.status === 409) {
					return message(form, 'changed', { status: 409 });
				}
				error(502, `API answered ${response.status} when changing a partnership`);
			}
		}
		redirect(303, detailPage(params.id));
	}
};
