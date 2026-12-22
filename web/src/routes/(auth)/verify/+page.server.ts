import { error } from '@sveltejs/kit';
import { createApi } from '#lib/server/api/client.js';
import type { PageServerLoad } from './$types';

/**
 * The link from the confirmation mail. Confirms on opening; opening it again later still works (the API allows
 * that), so a mail program looking at the link first does no harm.
 */
export const load: PageServerLoad = async ({ url, fetch }) => {
	const token = url.searchParams.get('token');
	if (!token) return { state: 'invalid' as const };
	const { data, response } = await createApi(fetch).POST('/api/v1/accounts/verify', {
		body: { token }
	});
	if (data) return { state: data.approved ? ('approved' as const) : ('pending' as const) };
	if (response.status === 400 || response.status === 422) return { state: 'invalid' as const };
	if (response.status === 429) return { state: 'too_many' as const };
	error(502, `API answered ${response.status} on confirming an address`);
};
