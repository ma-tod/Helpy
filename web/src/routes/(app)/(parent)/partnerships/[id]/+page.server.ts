import { error, redirect } from '@sveltejs/kit';
import { fail, message, superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import { partnershipTimeline } from '#lib/events.js';
import { endPartnershipSchema } from '#lib/schemas.js';
import { createApi } from '#lib/server/api/client.js';
import { toPartnershipView } from '#lib/server/partnerships.js';
import type { Actions, PageServerLoad } from './$types';

const schema = zod4(endPartnershipSchema);

export const load: PageServerLoad = async ({ fetch, locals, params }) => {
	const api = createApi(fetch, locals.token);
	const path = { params: { path: { partnership_id: params.id } } };
	const [partnership, events, subjects] = await Promise.all([
		api.GET('/api/v1/partnerships/{partnership_id}', path),
		api.GET('/api/v1/partnerships/{partnership_id}/events', path),
		api.GET('/api/v1/subjects')
	]);
	if ([403, 404, 422].includes(partnership.response.status)) error(404, 'Partnership not found');
	if (!partnership.data || !events.data || !subjects.data) {
		error(502, 'API could not load the partnership');
	}

	const labels = new Map(subjects.data.map((s) => [s.id, s.label]));
	const subjectLabel = (id: string) => labels.get(id) ?? '?';
	return {
		partnership: toPartnershipView(partnership.data, subjectLabel),
		timeline: partnershipTimeline(events.data.events, {
			subjectLabel,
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
