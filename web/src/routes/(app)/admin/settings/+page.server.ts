import { error } from '@sveltejs/kit';
import { fail, message, superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import { loadLegal } from '#lib/legal/legal.server.js';
import { createApi } from '#lib/server/api/client.js';
import { loadAll } from '#lib/server/api/load.js';
import { settingsSchema } from '#lib/settings/schema.js';
import { toFlagsUpdate, toSettingsForm } from '#lib/settings/settings.js';
import type { Actions, PageServerLoad } from './$types';

const schema = zod4(settingsSchema);

export const load: PageServerLoad = async ({ fetch, locals }) => {
	const [[flags], legal] = await Promise.all([
		loadAll('settings', [createApi(fetch, locals.token).GET('/api/v1/settings/feature-flags')]),
		loadLegal(fetch)
	]);
	return {
		form: await superValidate(toSettingsForm(flags), schema, { errors: false }),
		termsVersion: legal.terms_version,
		imprintMissing: !legal.imprint.trim()
	};
};

export const actions: Actions = {
	default: async ({ request, fetch, locals }) => {
		const form = await superValidate(request, schema);
		if (!form.valid) return fail(400, { form });

		const api = createApi(fetch, locals.token);
		// Merged into what is stored now: types the page doesn't show keep their visibility.
		const [flags] = await loadAll('settings', [api.GET('/api/v1/settings/feature-flags')]);
		const { data, response } = await api.PATCH('/api/v1/settings/feature-flags', {
			body: toFlagsUpdate(form.data, flags.event_visibility)
		});
		if (!data) error(502, `API answered ${response.status} when saving the settings`);
		form.data = toSettingsForm(data);
		return message(form, 'saved');
	}
};
