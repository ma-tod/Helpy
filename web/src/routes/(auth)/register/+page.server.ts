import { error, redirect } from '@sveltejs/kit';
import { fail, message, setError, superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import { registerSchema } from '#lib/schemas.js';
import { createApi, type PublicSettings } from '#lib/server/api/client.js';
import { toRegisterBody } from '#lib/server/registration.js';
import { setSession } from '#lib/server/session.js';
import type { Actions, PageServerLoad } from './$types';

async function loadOptions(fetch: typeof globalThis.fetch) {
	const api = createApi(fetch);
	const [settings, subjects] = await Promise.all([
		api.GET('/api/v1/settings/public'),
		api.GET('/api/v1/subjects')
	]);
	if (!settings.data || !subjects.data) error(502, 'API could not load the registration options');
	return {
		settings: settings.data,
		// Inactive subjects stay for old items, but can't be picked anymore.
		subjects: subjects.data
			.filter((s) => s.active)
			.map(({ id, label }) => ({ id, label }))
			.sort((a, b) => a.label.localeCompare(b.label))
	};
}

const schema = (settings: PublicSettings) =>
	zod4(
		registerSchema({
			allowTeacher: settings.allow_teacher_accounts,
			allowPrice: settings.allow_member_price
		})
	);

export const load: PageServerLoad = async ({ fetch }) => {
	const options = await loadOptions(fetch);
	return { ...options, form: await superValidate(schema(options.settings)) };
};

export const actions: Actions = {
	default: async ({ request, fetch, cookies }) => {
		const { settings } = await loadOptions(fetch);
		const form = await superValidate(request, schema(settings));
		const body = toRegisterBody(form.data, {
			allowTeacher: settings.allow_teacher_accounts,
			allowPrice: settings.allow_member_price
		});
		// The form goes back to the browser on errors; the password has to be typed again.
		form.data.password = '';
		if (!form.valid) return fail(400, { form });

		const api = createApi(fetch);
		const { data, response } = await api.POST('/api/v1/accounts/register', { body });
		if (!data) {
			if (response.status === 409) return setError(form, 'email', 'email_taken', { status: 409 });
			// The API checks email addresses more strictly (e.g. reserved domains); the form has
			// already checked everything else.
			if (response.status === 422) return setError(form, 'email', 'email_invalid');
			// Teachers turned off meanwhile, or an outside address the school doesn't allow.
			if (response.status === 403) return message(form, 'not_allowed', { status: 403 });
			error(502, `API answered ${response.status} on registration`);
		}

		if (data.approval_status === 'approved') {
			const login = await api.POST('/api/v1/auth/login', {
				body: { email: body.email, password: body.password }
			});
			if (login.data) {
				setSession(cookies, login.data);
				redirect(303, '/');
			}
		}
		return { form, registered: { email: data.email, privileges: form.data.privileges } };
	}
};
