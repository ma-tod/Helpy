import { error, redirect } from '@sveltejs/kit';
import { fail, message, superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import { partnershipTimeline } from '#lib/events.js';
import { endPartnershipSchema } from '#lib/partnerships/schema.js';
import { createApi } from '#lib/server/api/client.js';
import { loadAll, subjectLabel } from '#lib/server/api/load.js';
import { toPartnershipView } from '#lib/partnerships/partnership-view.js';
import type { Actions, PageServerLoad } from './$types';

const schema = zod4(endPartnershipSchema);

export const load: PageServerLoad = async ({ fetch, locals, params }) => {
	const api = createApi(fetch, locals.token);
	const path = { params: { path: { partnership_id: params.id } } };
	const [partnership, events, subjects] = await loadAll(
		'partnership',
		[
			api.GET('/api/v1/partnerships/{partnership_id}', path),
			api.GET('/api/v1/partnerships/{partnership_id}/events', path),
			api.GET('/api/v1/subjects')
		],
		{ item: 0 }
	);

	const label = subjectLabel(subjects);
	return {
		// Tutors see the student and family, parents the tutor.
		asTutor: locals.account?.privileges === 'member',
		partnership: toPartnershipView(partnership, label),
		timeline: partnershipTimeline(events.events, {
			subjectLabel: label,
			me: locals.account?.id ?? ''
		}),
		form: await superValidate(schema)
	};
};

export const actions: Actions = {
	end: async ({ request, fetch, locals, params }) => {
		const form = await superValidate(request, schema);
		if (!form.valid) return fail(400, { form });

		const { response } = await createApi(fetch, locals.token).POST(
			'/api/v1/partnerships/{partnership_id}/end',
			{ params: { path: { partnership_id: params.id } }, body: form.data }
		);
		if (!response.ok) {
			// Ended in the meantime (by the tutor or the school).
			if (response.status === 409 || response.status === 404) {
				return message(form, 'changed', { status: 409 });
			}
			error(502, `API answered ${response.status} when ending a partnership`);
		}
		redirect(303, `/partnerships/${params.id}`);
	}
};
