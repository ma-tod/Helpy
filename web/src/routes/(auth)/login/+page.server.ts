import { error, redirect } from '@sveltejs/kit';
import { fail, message, superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import { loginSchema } from '#lib/account/schema.js';
import { createApi } from '#lib/server/api/client.js';
import { safeRedirect } from '#lib/server/auth/guard.js';
import { setSession } from '#lib/server/auth/session.js';
import type { Actions, PageServerLoad } from './$types';

const schema = zod4(loginSchema);

export const load: PageServerLoad = async ({ url }) => ({
	form: await superValidate(schema),
	// Set by the page that saves a new password.
	passwordChanged: url.searchParams.get('password') === 'changed'
});

export const actions: Actions = {
	default: async ({ request, cookies, fetch, url }) => {
		const form = await superValidate(request, schema);
		const { email, password } = form.data;
		form.data.password = '';
		if (!form.valid) return fail(400, { form });

		const { data, response } = await createApi(fetch).POST('/api/v1/auth/login', {
			body: { email, password }
		});
		if (!data) {
			// The API answers the same for a wrong password and an account that isn't approved yet.
			if (response.status === 401 || response.status === 422) {
				return message(form, 'credentials', { status: 400 });
			}
			error(502, `API answered ${response.status} on login`);
		}

		setSession(cookies, data);
		redirect(303, safeRedirect(url.searchParams.get('redirectTo')));
	}
};
