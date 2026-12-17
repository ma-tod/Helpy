import createClient from 'openapi-fetch';
import { API_URL } from '$app/env/private';
import type { paths } from './schema';

/** Typed API client. Pass the `fetch` of the load function or action. */
export function createApi(fetch: typeof globalThis.fetch) {
	return createClient<paths>({ baseUrl: API_URL, fetch });
}
