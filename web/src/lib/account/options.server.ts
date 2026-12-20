import type { ProfileOptions } from '#lib/account/profile.js';
import { createApi, type Account } from '#lib/server/api/client.js';
import { loadAll, pickableSubjects } from '#lib/server/api/load.js';

/** Whether the school allows prices, and the subjects to pick from (both public). */
export async function loadSchoolOptions(fetch: typeof globalThis.fetch) {
	const api = createApi(fetch);
	const [settings, subjects] = await loadAll('profile options', [
		api.GET('/api/v1/settings/public'),
		api.GET('/api/v1/subjects')
	]);
	return { allowPrice: settings.allow_member_price, subjects: pickableSubjects(subjects) };
}

/** What an account of this type can have edited. */
export async function loadProfileOptions(
	fetch: typeof globalThis.fetch,
	role: Account['privileges']
): Promise<ProfileOptions> {
	const isTutor = role === 'member';
	if (!isTutor && role !== 'teacher') return { isTutor, allowPrice: false, subjects: null };
	const { allowPrice, subjects } = await loadSchoolOptions(fetch);
	return { isTutor, allowPrice: isTutor && allowPrice, subjects };
}
