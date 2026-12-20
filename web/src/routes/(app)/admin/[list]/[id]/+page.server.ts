import { error, fail, redirect, type RequestEvent } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { listOf, toAccountRow } from '#lib/account/account-list.js';
import { createApi } from '#lib/server/api/client.js';
import { loadAll, subjectLabel } from '#lib/server/api/load.js';
import type { Actions, PageServerLoad, RouteParams } from './$types';

/** One page for both lists (`/admin/tutors/…`, `/admin/accounts/…`), so the menu marks the right one. */
export const load: PageServerLoad = async ({ fetch, locals, params }) => {
	if (params.list !== 'tutors' && params.list !== 'accounts') error(404, 'Not found');
	const api = createApi(fetch, locals.token);
	const [account, subjects] = await loadAll(
		'account',
		[
			api.GET('/api/v1/accounts/{account_id}', { params: { path: { account_id: params.id } } }),
			api.GET('/api/v1/subjects')
		],
		{ item: 0 }
	);
	if (account.deleted) error(404, 'Account not found');
	const list = listOf(account.privileges);
	if (params.list !== list) {
		redirect(307, resolve('/(app)/admin/[list]/[id]', { list, id: params.id }));
	}

	return {
		list,
		person: {
			...toAccountRow(account),
			gender: account.gender,
			tosAgreed: account.tos_agreed,
			bio: account.public_bio,
			schoolInfo: account.admin_info ?? '',
			notes: account.admin_notes ?? '',
			application: account.application ?? '',
			price: account.price ?? null,
			// Only tutors and teachers have subjects.
			subjects:
				account.subjects?.map(subjectLabel(subjects)).sort((a, b) => a.localeCompare(b)) ?? null
		}
	};
};

/** Approve or decline; 409 if another admin decided in the meantime. */
async function decide(
	{ fetch, locals, params }: RequestEvent<RouteParams>,
	approval_status: 'approved' | 'rejected'
) {
	const { response } = await createApi(fetch, locals.token).PATCH('/api/v1/accounts/{account_id}', {
		params: { path: { account_id: params.id } },
		body: { approval_status }
	});
	if (response.ok) return { done: approval_status };
	if ([404, 409].includes(response.status)) return fail(409, { changed: true });
	error(502, `API answered ${response.status} when deciding on an account`);
}

export const actions: Actions = {
	approve: (event) => decide(event, 'approved'),
	decline: (event) => decide(event, 'rejected')
};
