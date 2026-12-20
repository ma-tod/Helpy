import { error, redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { listOf } from '#lib/account/account-list.js';
import { partnershipTimeline } from '#lib/events.js';
import { endPartnership, endPartnershipForm } from '#lib/partnerships/end.server.js';
import { toPartnershipView } from '#lib/partnerships/partnership-view.js';
import { createApi } from '#lib/server/api/client.js';
import { loadAll, subjectLabel } from '#lib/server/api/load.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ fetch, locals, params }) => {
	const api = createApi(fetch, locals.token);
	const path = { params: { path: { partnership_id: params.id } } };
	const [partnership, { events }, { accounts }, { requests }, subjects] = await loadAll(
		'partnership',
		[
			api.GET('/api/v1/partnerships/{partnership_id}', path),
			api.GET('/api/v1/partnerships/{partnership_id}/events', path),
			api.GET('/api/v1/accounts'),
			// The list, because opening a single request would mark it as seen.
			api.GET('/api/v1/requests'),
			api.GET('/api/v1/subjects')
		],
		{ item: 0 }
	);

	const label = subjectLabel(subjects);
	/** `list` is where the account's page is; null if the account is deleted. */
	const person = ({ id, name, email }: { id: string; name: string; email: string }) => {
		const account = accounts.find((a) => a.id === id);
		return { id, name, email, list: account ? listOf(account.privileges) : null };
	};
	return {
		partnership: {
			...toPartnershipView(partnership, label),
			studentId: partnership.student.id,
			tutor: person(partnership.member),
			owner: person(partnership.student_owner)
		},
		notes: partnership.admin_notes ?? '',
		// Partnerships go on when their request is deleted.
		requestExists: requests.some((r) => r.id === partnership.request_id),
		timeline: partnershipTimeline(events, {
			subjectLabel: label,
			me: locals.account?.id ?? '',
			names: new Map(accounts.map((a) => [a.id, a.name]))
		}),
		endForm: await endPartnershipForm()
	};
};

export const actions: Actions = {
	end: (event) =>
		endPartnership(
			event,
			event.params.id,
			resolve('/(app)/admin/partnerships/[id]', { id: event.params.id })
		),
	delete: async ({ fetch, locals, params }) => {
		const { response } = await createApi(fetch, locals.token).DELETE(
			'/api/v1/partnerships/{partnership_id}',
			{ params: { path: { partnership_id: params.id } } }
		);
		// Already gone is fine too.
		if (!response.ok && response.status !== 404) {
			error(502, `API answered ${response.status} when deleting a partnership`);
		}
		redirect(303, resolve('/(app)/admin/partnerships'));
	}
};
