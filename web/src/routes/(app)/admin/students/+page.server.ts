import { createApi } from '#lib/server/api/client.js';
import { loadAll } from '#lib/server/api/load.js';
import { toStudentRows } from '#lib/students/student-list.js';
import type { PageServerLoad } from './$types';

/** All students at once: the page filters them itself (tab and search are in the address). */
export const load: PageServerLoad = async ({ fetch, locals }) => {
	const api = createApi(fetch, locals.token);
	const [{ students }, { accounts }, { requests }, { partnerships }] = await loadAll('students', [
		api.GET('/api/v1/students'),
		api.GET('/api/v1/accounts'),
		api.GET('/api/v1/requests'),
		api.GET('/api/v1/partnerships')
	]);
	return { students: toStudentRows(students, accounts, requests, partnerships) };
};
