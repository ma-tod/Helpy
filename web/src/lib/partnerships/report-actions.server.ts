import { error, fail, type RequestEvent } from '@sveltejs/kit';
import { createApi } from '#lib/server/api/client.js';

/** Withdraw the tutor's own report while the school hasn't decided; 409 if it was decided meanwhile. */
export async function withdrawReport(event: RequestEvent<{ id: string }>) {
	const { response } = await createApi(event.fetch, event.locals.token).POST(
		'/api/v1/partnership-drafts/{draft_id}/withdraw',
		{ params: { path: { draft_id: event.params.id } } }
	);
	if (response.ok) return { done: 'withdraw' };
	if ([404, 409].includes(response.status)) return fail(409, { changed: true });
	error(502, `API answered ${response.status} when withdrawing a report`);
}
