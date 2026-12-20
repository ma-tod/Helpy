import createClient from 'openapi-fetch';
import { API_URL } from '$app/env/private';
import type { components, paths } from './schema';

export type Account = components['schemas']['AccountOut'];
export type Tokens = components['schemas']['TokenOut'];
export type PublicSettings = components['schemas']['PublicSettingsOut'];
export type Student = components['schemas']['StudentOut'];
export type Request = components['schemas']['RequestOut'];
export type Partnership = components['schemas']['PartnershipOut'];
export type Subject = components['schemas']['SubjectOut'];
export type Offer = components['schemas']['OfferOut'];
export type Draft = components['schemas']['DraftOut'];
export type Api = ReturnType<typeof createApi>;
export type CreateBody =
	paths['/api/v1/accounts']['post']['requestBody']['content']['application/json'];
export type RegisterBody =
	paths['/api/v1/accounts/register']['post']['requestBody']['content']['application/json'];

/**
 * Typed API client. Pass the `fetch` of the load function or action, and the access token for
 * requests on behalf of the logged-in account (`locals.token`).
 */
export function createApi(fetch: typeof globalThis.fetch, token?: string | null) {
	return createClient<paths>({
		baseUrl: API_URL,
		fetch,
		headers: token ? { Authorization: `Bearer ${token}` } : undefined
	});
}
