import { error, redirect } from '@sveltejs/kit';
import { fail, message, superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import { loadLegal } from '#lib/legal/legal.server.js';
import { legalSchema } from '#lib/legal/schema.js';
import { createApi } from '#lib/server/api/client.js';
import type { Actions, PageServerLoad } from './$types';

const schema = zod4(legalSchema);

export const load: PageServerLoad = async ({ fetch }) => {
	const legal = await loadLegal(fetch);
	return {
		form: await superValidate(legal, schema, { errors: false }),
		version: legal.terms_version
	};
};

export const actions: Actions = {
	default: async ({ request, fetch, locals }) => {
		const form = await superValidate(request, schema);
		if (!form.valid) return fail(400, { form });

		const before = await loadLegal(fetch);
		const { data, response } = await createApi(fetch, locals.token).PATCH(
			'/api/v1/settings/legal',
			{
				body: { ...form.data, new_terms_version: false }
			}
		);
		if (!data) error(502, `API answered ${response.status} when saving the legal texts`);
		// New terms: the admin too agrees before going on.
		if (data.terms_version !== before.terms_version) redirect(303, '/terms/accept');
		return message(form, 'saved');
	}
};
