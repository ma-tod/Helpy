import { countBy, toAccountRow } from '#lib/account/account-list.js';
import { createApi } from '#lib/server/api/client.js';
import { loadAll } from '#lib/server/api/load.js';
import type { PageServerLoad } from './$types';

/**
 * Everyone but the tutors, who have their own page. All at once: the page filters them itself (tab and search are
 * in the address).
 */
export const load: PageServerLoad = async ({ fetch, locals }) => {
	const api = createApi(fetch, locals.token);
	const [{ accounts }, { students }, { requests }] = await loadAll('accounts', [
		api.GET('/api/v1/accounts'),
		api.GET('/api/v1/students'),
		api.GET('/api/v1/requests')
	]);
	const studentsOf = countBy(students, (s) => s.created_by);
	const requestsOf = countBy(
		requests.filter((r) => !r.closed),
		(r) => r.created_by
	);
	return {
		accounts: accounts
			.filter((a) => a.privileges !== 'member')
			.map((a) => ({
				...toAccountRow(a),
				students: studentsOf(a.id),
				openRequests: requestsOf(a.id)
			}))
	};
};
