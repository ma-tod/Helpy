import { error } from '@sveltejs/kit';
import { fail, message, setError, superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import { registerSchema } from '#lib/account/schema.js';
import { createApi, type PublicSettings } from '#lib/server/api/client.js';
import { loadAll, pickableSubjects } from '#lib/server/api/load.js';
import { toRegisterBody } from '#lib/account/registration.js';
import type { Actions, PageServerLoad } from './$types';
import { isYearRefused } from '#lib/years.js';

async function loadOptions(fetch: typeof globalThis.fetch) {
	const api = createApi(fetch);
	const [settings, subjects] = await loadAll('registration options', [
		api.GET('/api/v1/settings/public'),
		api.GET('/api/v1/subjects')
	]);
	return {
		settings,
		subjects: pickableSubjects(subjects),
		// For the year select, like the app layout gives it to every app page.
		yearRange: { min: settings.min_year, max: settings.max_year }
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
	default: async ({ request, fetch }) => {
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
		// Answers the same whether the address is taken or not.
		const { error: failure, response } = await api.POST('/api/v1/accounts/register', { body });
		if (response.status !== 202) {
			// The API checks email addresses more strictly (e.g. reserved domains); the form has
			// already checked everything else.
			if (isYearRefused(failure)) return setError(form, 'year', 'year_not_allowed');
			if (response.status === 422) return setError(form, 'email', 'email_invalid');
			// Teachers turned off meanwhile, or an outside address the school doesn't allow.
			if (response.status === 403) return message(form, 'not_allowed', { status: 403 });
			if (response.status === 429) return message(form, 'too_many', { status: 429 });
			error(502, `API answered ${response.status} on registration`);
		}
		// Nobody can log in before confirming the address, so the page shows how it goes on.
		return { form, registered: { email: body.email, privileges: form.data.privileges } };
	}
};
