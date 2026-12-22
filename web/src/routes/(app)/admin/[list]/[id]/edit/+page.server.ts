import { error, redirect } from '@sveltejs/kit';
import { fail, message, setError, superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import { resolve } from '$app/paths';
import { listOf } from '#lib/account/account-list.js';
import { loadProfileOptions } from '#lib/account/options.server.js';
import { profileData, toProfileBody } from '#lib/account/profile.js';
import { editAccountSchema } from '#lib/account/schema.js';
import { createApi, type Api } from '#lib/server/api/client.js';
import { loadAll } from '#lib/server/api/load.js';
import type { Actions, PageServerLoad } from './$types';
import { isYearRefused } from '#lib/years.js';

async function loadAccount(api: Api, id: string) {
	const [account] = await loadAll(
		'account',
		[api.GET('/api/v1/accounts/{account_id}', { params: { path: { account_id: id } } })],
		{ item: 0 }
	);
	if (account.deleted) error(404, 'Account not found');
	return account;
}

export const load: PageServerLoad = async ({ fetch, locals, params }) => {
	if (params.list !== 'tutors' && params.list !== 'accounts') error(404, 'Not found');
	const account = await loadAccount(createApi(fetch, locals.token), params.id);
	const list = listOf(account.privileges);
	if (params.list !== list) {
		redirect(307, resolve('/(app)/admin/[list]/[id]/edit', { list, id: params.id }));
	}
	const options = await loadProfileOptions(fetch, account.privileges);
	return {
		list,
		id: account.id,
		name: account.name,
		options,
		form: await superValidate(
			{ ...profileData(account), admin_notes: account.admin_notes ?? '' },
			zod4(editAccountSchema(options)),
			{ errors: false }
		)
	};
};

export const actions: Actions = {
	default: async ({ request, fetch, locals, params }) => {
		const api = createApi(fetch, locals.token);
		const account = await loadAccount(api, params.id);
		const options = await loadProfileOptions(fetch, account.privileges);
		const form = await superValidate(request, zod4(editAccountSchema(options)));
		if (!form.valid) return fail(400, { form });

		const { error: failure, response } = await api.PATCH('/api/v1/accounts/{account_id}', {
			params: { path: { account_id: params.id } },
			body: {
				...toProfileBody(form.data, account, options),
				admin_notes: form.data.admin_notes
			}
		});
		if (!response.ok) {
			if (isYearRefused(failure)) return setError(form, 'year', 'year_not_allowed');
			// A subject was turned off meanwhile.
			if (response.status === 404) return message(form, 'changed', { status: 409 });
			error(502, `API answered ${response.status} when changing an account`);
		}
		redirect(
			303,
			resolve('/(app)/admin/[list]/[id]', { list: listOf(account.privileges), id: params.id })
		);
	}
};
