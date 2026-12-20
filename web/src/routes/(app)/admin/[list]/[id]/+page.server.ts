import { error, fail, redirect, type RequestEvent } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { listOf, toAccountRow } from '#lib/account/account-list.js';
import { createApi } from '#lib/server/api/client.js';
import { loadAll, subjectLabel } from '#lib/server/api/load.js';
import { summarize } from '#lib/students/summary.js';
import type { Actions, PageServerLoad, RouteParams } from './$types';

/** One page for both lists (`/admin/tutors/…`, `/admin/accounts/…`), so the menu marks the right one. */
export const load: PageServerLoad = async ({ fetch, locals, params }) => {
	if (params.list !== 'tutors' && params.list !== 'accounts') error(404, 'Not found');
	const api = createApi(fetch, locals.token);
	const [account, subjects, { students }, { requests }, { partnerships }] = await loadAll(
		'account',
		[
			api.GET('/api/v1/accounts/{account_id}', { params: { path: { account_id: params.id } } }),
			api.GET('/api/v1/subjects'),
			api.GET('/api/v1/students'),
			api.GET('/api/v1/requests'),
			api.GET('/api/v1/partnerships')
		],
		{ item: 0 }
	);
	if (account.deleted) error(404, 'Account not found');
	const list = listOf(account.privileges);
	if (params.list !== list) {
		redirect(307, resolve('/(app)/admin/[list]/[id]', { list, id: params.id }));
	}

	const label = subjectLabel(subjects);
	return {
		list,
		isSelf: account.id === locals.account?.id,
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
			subjects: account.subjects?.map(label).sort((a, b) => a.localeCompare(b)) ?? null
		},
		/** The students this account created, to choose from when deleting it. */
		students: students
			.filter((s) => s.created_by === account.id)
			.map(({ id, name, year }) => {
				const { openRequests, activePartnerships } = summarize(id, requests, partnerships, label);
				return { id, name, year, openRequests: openRequests.length, activePartnerships };
			})
			.sort((a, b) => a.name.localeCompare(b.name))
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
	decline: (event) => decide(event, 'rejected'),
	delete: async ({ request, fetch, locals, params }) => {
		// Not here: an admin would lock themselves out.
		if (params.id === locals.account?.id) error(403, 'Not your own account');
		const students = (await request.formData()).getAll('students').map(String);
		const { response } = await createApi(fetch, locals.token).DELETE(
			'/api/v1/accounts/{account_id}',
			{ params: { path: { account_id: params.id }, query: { delete_students: students } } }
		);
		// The account or a chosen student is gone meanwhile; the API has deleted nothing then.
		if ([404, 409].includes(response.status)) return fail(409, { changed: true });
		if (!response.ok) error(502, `API answered ${response.status} when deleting an account`);
		redirect(303, params.list === 'tutors' ? '/admin/tutors' : '/admin/accounts');
	}
};
