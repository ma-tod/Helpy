import { countBy } from '#lib/account/account-list.js';
import { ACTIVE_OFFER } from '#lib/offers/my-offer.js';
import { requestState, type RequestRow } from '#lib/requests/request-list.js';
import { createApi } from '#lib/server/api/client.js';
import { loadAll, subjectLabel } from '#lib/server/api/load.js';
import type { PageServerLoad } from './$types';

/** All requests at once: the page filters them itself (tab and search are in the address). */
export const load: PageServerLoad = async ({ fetch, locals }) => {
	const api = createApi(fetch, locals.token);
	const [{ requests }, { students }, { accounts }, { offers }, subjects] = await loadAll(
		'requests',
		[
			api.GET('/api/v1/requests'),
			api.GET('/api/v1/students'),
			api.GET('/api/v1/accounts'),
			api.GET('/api/v1/offers'),
			api.GET('/api/v1/subjects')
		]
	);
	const label = subjectLabel(subjects);
	const studentOf = new Map(students.map((s) => [s.id, s]));
	const nameOf = new Map(accounts.map((a) => [a.id, a.name]));
	const offersOn = countBy(
		offers.filter((o) => ACTIVE_OFFER.has(o.status)),
		(o) => o.request_id
	);
	return {
		requests: requests.map((r): RequestRow => {
			const student = studentOf.get(r.student_id);
			return {
				id: r.id,
				student: student?.name ?? '?',
				year: student?.year ?? null,
				owner: nameOf.get(r.created_by) ?? null,
				state: requestState(r),
				placed: r.successful === true,
				subjects: r.subjects.map((s) => ({ label: label(s.subject_id), hours: s.hours })),
				offers: offersOn(r.id),
				createdAt: r.created_at
			};
		})
	};
};
