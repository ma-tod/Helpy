import { error, redirect } from '@sveltejs/kit';
import { fail, message, setError, superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import { toReportBody } from '#lib/partnerships/report.js';
import { reportSchema } from '#lib/partnerships/schema.js';
import { createApi } from '#lib/server/api/client.js';
import { loadAll, pickableSubjects } from '#lib/server/api/load.js';
import type { Actions, PageServerLoad } from './$types';
import { isYearRefused } from '#lib/years.js';

const schema = zod4(reportSchema);

export const load: PageServerLoad = async ({ fetch, locals, params }) => {
	const api = createApi(fetch, locals.token);
	const [draft, subjects] = await loadAll(
		'report',
		[
			api.GET('/api/v1/partnership-drafts/{draft_id}', {
				params: { path: { draft_id: params.id } }
			}),
			api.GET('/api/v1/subjects')
		],
		{ item: 0 }
	);
	// Decided or withdrawn: nothing to change anymore.
	if (draft.status !== 'pending') redirect(303, `/partnerships/reports/${params.id}`);

	const initial = {
		student_name: draft.student_name,
		student_gender: draft.student_gender,
		student_year: draft.student_year,
		student_email: draft.student_email ?? '',
		subject_ids: draft.subjects.map((s) => s.subject_id),
		hours: draft.subjects.map((s) => Math.round(s.hours)),
		info: draft.info
	};
	return {
		id: draft.id,
		subjects: pickableSubjects(subjects),
		form: await superValidate(initial, schema, { errors: false })
	};
};

export const actions: Actions = {
	default: async ({ request, fetch, locals, params }) => {
		const form = await superValidate(request, schema);
		if (!form.valid) return fail(400, { form });

		const { error: failure, response } = await createApi(fetch, locals.token).PATCH(
			'/api/v1/partnership-drafts/{draft_id}',
			{ params: { path: { draft_id: params.id } }, body: toReportBody(form.data) }
		);
		if (!response.ok) {
			if (isYearRefused(failure)) return setError(form, 'student_year', 'year_not_allowed');
			// Decided or withdrawn meanwhile, or a subject was turned off.
			if ([404, 409, 422].includes(response.status)) {
				return message(form, 'changed', { status: 409 });
			}
			error(502, `API answered ${response.status} when changing a report`);
		}
		redirect(303, `/partnerships/reports/${params.id}`);
	}
};
