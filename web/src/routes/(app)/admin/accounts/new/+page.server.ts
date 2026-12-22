import { error, redirect } from '@sveltejs/kit';
import { fail, message, setError, superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import { resolve } from '$app/paths';
import { listOf } from '#lib/account/account-list.js';
import { loadSchoolOptions } from '#lib/account/options.server.js';
import { toCreateBody } from '#lib/account/registration.js';
import { createAccountSchema } from '#lib/account/schema.js';
import { createApi } from '#lib/server/api/client.js';
import type { Actions, PageServerLoad } from './$types';
import { isYearRefused } from '#lib/years.js';

export const load: PageServerLoad = async ({ fetch, url }) => {
	const options = await loadSchoolOptions(fetch);
	// The tutors' list starts with "tutor" picked.
	const privileges =
		url.searchParams.get('role') === 'member' ? ('member' as const) : ('user' as const);
	return {
		...options,
		form: await superValidate({ privileges }, zod4(createAccountSchema(options)), {
			errors: false
		})
	};
};

export const actions: Actions = {
	default: async ({ request, fetch, locals }) => {
		const options = await loadSchoolOptions(fetch);
		const form = await superValidate(request, zod4(createAccountSchema(options)));
		const body = toCreateBody(form.data, options);
		// Never send passwords back to the browser.
		form.data.password = '';
		if (!form.valid) return fail(400, { form });

		const {
			data,
			error: failure,
			response
		} = await createApi(fetch, locals.token).POST('/api/v1/accounts', {
			body
		});
		if (!data) {
			if (response.status === 409) return setError(form, 'email', 'email_taken', { status: 409 });
			// The API checks email addresses more strictly; the form has already checked everything else.
			if (isYearRefused(failure)) return setError(form, 'year', 'year_not_allowed');
			if (response.status === 422) return setError(form, 'email', 'email_invalid');
			// A subject was turned off meanwhile.
			if (response.status === 404) return message(form, 'changed', { status: 409 });
			error(502, `API answered ${response.status} when creating an account`);
		}
		redirect(
			303,
			resolve('/(app)/admin/[list]/[id]', { list: listOf(data.privileges), id: data.id })
		);
	}
};
