import { toReviewOffer, toReviewRequest } from '#lib/offers/review.js';
import { reviewActions } from '#lib/offers/review.server.js';
import { createApi } from '#lib/server/api/client.js';
import { loadAll, subjectLabel } from '#lib/server/api/load.js';
import type { Actions, PageServerLoad } from './$types';

/** All offers at once: the page filters them itself (tab and search are in the address). */
export const load: PageServerLoad = async ({ fetch, locals }) => {
	const api = createApi(fetch, locals.token);
	const [{ offers }, { requests }, { students }, { accounts }, subjects] = await loadAll('offers', [
		api.GET('/api/v1/offers'),
		api.GET('/api/v1/requests'),
		api.GET('/api/v1/students'),
		api.GET('/api/v1/accounts'),
		api.GET('/api/v1/subjects')
	]);
	const label = subjectLabel(subjects);
	const withOffers = new Set(offers.map((o) => o.request_id));
	return {
		offers: offers.map((o) => toReviewOffer(o, label)),
		requests: requests
			.filter((r) => withOffers.has(r.id))
			.map((r) => toReviewRequest(r, students, accounts, label))
	};
};

export const actions: Actions = reviewActions;
