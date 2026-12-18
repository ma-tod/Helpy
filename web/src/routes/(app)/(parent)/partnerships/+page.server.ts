import { error } from '@sveltejs/kit';
import { createApi } from '#lib/server/api/client.js';
import { toPartnershipView } from '#lib/server/partnerships.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ fetch, locals, url }) => {
	const api = createApi(fetch, locals.token);
	const ended = url.searchParams.has('ended');
	const [partnerships, subjects] = await Promise.all([
		api.GET('/api/v1/partnerships', {
			params: { query: { status: ended ? 'ended' : 'active' } }
		}),
		api.GET('/api/v1/subjects')
	]);
	if (!partnerships.data || !subjects.data) error(502, 'API could not load the partnerships');

	const labels = new Map(subjects.data.map((s) => [s.id, s.label]));
	return {
		ended,
		// Newest first: recently ended / recently started on top.
		partnerships: partnerships.data.partnerships
			.map((p) => toPartnershipView(p, (id) => labels.get(id) ?? '?'))
			.sort((a, b) => (b.endedAt ?? b.createdAt).localeCompare(a.endedAt ?? a.createdAt))
	};
};
