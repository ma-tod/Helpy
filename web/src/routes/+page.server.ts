import { createApi } from '#lib/server/api/client.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ fetch }) => {
	try {
		const { data } = await createApi(fetch).GET('/api/v1/settings/public');
		return { lessonMinutes: data?.lesson_minutes ?? null };
	} catch {
		return { lessonMinutes: null };
	}
};
