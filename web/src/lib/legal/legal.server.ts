import { createApi } from '#lib/server/api/client.js';
import { loadAll } from '#lib/server/api/load.js';

/** The school's parts of the legal pages; public, so no token. */
export async function loadLegal(fetch: typeof globalThis.fetch) {
	const [legal] = await loadAll('legal texts', [createApi(fetch).GET('/api/v1/settings/legal')]);
	return legal;
}
