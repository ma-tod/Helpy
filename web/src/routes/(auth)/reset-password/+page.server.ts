import { error, redirect } from '@sveltejs/kit';
import { fail, message, setError, superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import { resetPasswordSchema } from '#lib/account/schema.js';
import { createApi } from '#lib/server/api/client.js';
import type { Actions, PageServerLoad } from './$types';

const schema = zod4(resetPasswordSchema);

export const load: PageServerLoad = async ({ url }) => {
	const token = url.searchParams.get('token') ?? '';
	return {
		form: await superValidate({ token, password: '', password_repeat: '' }, schema, {
			errors: false
		})
	};
};

export const actions: Actions = {
	default: async ({ request, fetch }) => {
		const form = await superValidate(request, schema);
		const { token, password } = form.data;
		form.data.password = '';
		form.data.password_repeat = '';
		if (!form.valid) return fail(400, { form });
		if (!token) return message(form, 'invalid_link', { status: 400 });

		const { response } = await createApi(fetch).POST('/api/v1/accounts/password-reset/confirm', {
			body: { token, password }
		});
		if (response.status === 204) redirect(303, '/login?password=changed');
		if (response.status === 400) return message(form, 'invalid_link', { status: 400 });
		if (response.status === 422) return setError(form, 'password', 'password_short');
		if (response.status === 429) return message(form, 'too_many', { status: 429 });
		error(502, `API answered ${response.status} on setting a new password`);
	}
};
