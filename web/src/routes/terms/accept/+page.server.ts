import { error, redirect } from '@sveltejs/kit';
import { fail, superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import { tosSchema } from '#lib/account/schema.js';
import { loadLegal } from '#lib/legal/legal.server.js';
import { createApi } from '#lib/server/api/client.js';
import type { Actions, PageServerLoad } from './$types';

const schema = zod4(tosSchema);

export const load: PageServerLoad = async ({ fetch, locals }) => ({
	form: await superValidate(schema),
	legal: await loadLegal(fetch),
	// Agreed to an older version before (accounts an admin created never have).
	updated: locals.account?.tos_version != null
});

export const actions: Actions = {
	default: async ({ request, fetch, locals }) => {
		const form = await superValidate(request, schema);
		if (!form.valid) return fail(400, { form });

		const { response } = await createApi(fetch, locals.token).POST('/api/v1/accounts/me/tos');
		if (!response.ok) error(502, `API answered ${response.status} when accepting the terms`);
		redirect(303, '/');
	}
};
