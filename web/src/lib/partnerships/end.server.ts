import { error, redirect, type RequestEvent } from '@sveltejs/kit';
import { fail, message, superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import { createApi } from '#lib/server/api/client.js';
import { endPartnershipSchema } from './schema.js';

const schema = zod4(endPartnershipSchema);

export const endPartnershipForm = () => superValidate(schema);

/** The `end` action behind `end-partnership.svelte`; `page` is where the partnership is shown. */
export async function endPartnership(
	{ request, fetch, locals }: RequestEvent,
	id: string,
	page: string
) {
	const form = await superValidate(request, schema);
	if (!form.valid) return fail(400, { form });

	const { response } = await createApi(fetch, locals.token).POST(
		'/api/v1/partnerships/{partnership_id}/end',
		{ params: { path: { partnership_id: id } }, body: form.data }
	);
	if (!response.ok) {
		// Ended or deleted in the meantime by someone else.
		if (response.status === 409 || response.status === 404) {
			return message(form, 'changed', { status: 409 });
		}
		error(502, `API answered ${response.status} when ending a partnership`);
	}
	redirect(303, page);
}
