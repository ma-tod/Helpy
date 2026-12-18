import { createApi } from '#lib/server/api/client.js';
import { loadAll, subjectLabel } from '#lib/server/api/load.js';
import { changeOffer } from '#lib/offers/actions.server.js';
import { ACTIVE_OFFER, toMyOffer } from '#lib/offers/my-offer.js';
import type { Actions, PageServerLoad } from './$types';

export type OfferTab = 'all' | 'running' | 'done';

export const load: PageServerLoad = async ({ fetch, locals, url }) => {
	const api = createApi(fetch, locals.token);
	const [offers, partnerships, subjects] = await loadAll('offers', [
		api.GET('/api/v1/offers'),
		api.GET('/api/v1/partnerships'),
		api.GET('/api/v1/subjects')
	]);

	const label = subjectLabel(subjects);
	// Running first, newest first within.
	const all = offers.offers
		.map((o) => toMyOffer(o, label, partnerships.partnerships))
		.sort(
			(a, b) =>
				Number(ACTIVE_OFFER.has(b.status)) - Number(ACTIVE_OFFER.has(a.status)) ||
				b.createdAt.localeCompare(a.createdAt)
		);
	const running = all.filter((o) => ACTIVE_OFFER.has(o.status));
	const tab = (url.searchParams.get('tab') ?? 'all') as OfferTab;
	return {
		tab,
		counts: { all: all.length, running: running.length, done: all.length - running.length },
		offers:
			tab === 'running'
				? running
				: tab === 'done'
					? all.filter((o) => !ACTIVE_OFFER.has(o.status))
					: all
	};
};

export const actions: Actions = {
	resubmit: (event) => changeOffer('resubmit', event)
};
