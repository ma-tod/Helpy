import { error, redirect } from '@sveltejs/kit';
import { fail, message, setError, superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import { HOURS_MIN } from '#lib/forms.js';
import { toReportBody } from '#lib/partnerships/report.js';
import { reportSchema } from '#lib/partnerships/schema.js';
import { createApi } from '#lib/server/api/client.js';
import { loadAll, pickableSubjects } from '#lib/server/api/load.js';
import type { Actions, PageServerLoad } from './$types';
import { isYearRefused } from '#lib/years.js';

const schema = zod4(reportSchema);

export const load: PageServerLoad = async ({ fetch, locals }) => {
	const [subjects] = await loadAll('report form', [
		createApi(fetch, locals.token).GET('/api/v1/subjects')
	]);
	const initial = {
		student_name: '',
		student_gender: '',
		student_year: undefined,
		student_email: '',
		subject_ids: [''],
		hours: [HOURS_MIN],
		info: ''
	};
	return {
		subjects: pickableSubjects(subjects),
		form: await superValidate(initial, schema, { errors: false })
	};
};

export const actions: Actions = {
	default: async ({ request, fetch, locals }) => {
		const form = await superValidate(request, schema);
		if (!form.valid) return fail(400, { form });

		const {
			data,
			error: failure,
			response
		} = await createApi(fetch, locals.token).POST('/api/v1/partnership-drafts', {
			body: toReportBody(form.data)
		});
		if (!data) {
			if (isYearRefused(failure)) return setError(form, 'student_year', 'year_not_allowed');
			// A subject was turned off while the form was open.
			if ([404, 422].includes(response.status)) return message(form, 'changed', { status: 409 });
			error(502, `API answered ${response.status} when reporting tutoring`);
		}
		redirect(303, `/partnerships/reports/${data.id}`);
	}
};
