import { error, type Cookies } from '@sveltejs/kit';
import { createApi, type Account, type Tokens } from '#lib/server/api/client.js';

export const ACCESS_COOKIE = 'helpy_access';
export const REFRESH_COOKIE = 'helpy_refresh';

/** Seconds a token counts as expired before it really is, so it doesn't run out mid-request. */
const LEEWAY = 10;

/**
 * Expiry (unix seconds) from a JWT's payload, or null if it can't be read.
 */
export function tokenExpiry(token: string): number | null {
	try {
		const payload: unknown = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
		const exp = (payload as { exp?: unknown }).exp;
		return typeof exp === 'number' ? exp : null;
	} catch {
		return null;
	}
}

export function isExpired(token: string, now = Date.now() / 1000): boolean {
	const exp = tokenExpiry(token);
	return exp === null || exp - LEEWAY <= now;
}

/** Both tokens as httpOnly cookies */
export function setSession(cookies: Cookies, tokens: Tokens, now = Date.now() / 1000) {
	for (const [name, token] of [
		[ACCESS_COOKIE, tokens.access_token],
		[REFRESH_COOKIE, tokens.refresh_token]
	] as const) {
		const exp = tokenExpiry(token);
		cookies.set(name, token, {
			path: '/',
			httpOnly: true,
			sameSite: 'lax',
			maxAge: exp ? Math.max(0, Math.floor(exp - now)) : undefined
		});
	}
}

export function clearSession(cookies: Cookies) {
	cookies.delete(ACCESS_COOKIE, { path: '/' });
	cookies.delete(REFRESH_COOKIE, { path: '/' });
}

async function fetchAccount(
	fetch: typeof globalThis.fetch,
	token: string
): Promise<Account | null> {
	const { data, response } = await createApi(fetch, token).GET('/api/v1/accounts/me');
	if (data) return data;
	if (response.status === 401) return null;
	error(502, `API answered ${response.status} when loading the account`);
}

async function refreshTokens(
	fetch: typeof globalThis.fetch,
	refreshToken: string
): Promise<Tokens | null> {
	const { data } = await createApi(fetch, refreshToken).POST('/api/v1/auth/refresh');
	return data ?? null;
}

/**
 * The logged-in account from the cookies. An expired access token is renewed with the refresh
 * token; if neither works, the cookies are removed.
 */
export async function loadSession(
	cookies: Cookies,
	fetch: typeof globalThis.fetch
): Promise<{ account: Account; token: string } | null> {
	const access = cookies.get(ACCESS_COOKIE);
	const refresh = cookies.get(REFRESH_COOKIE);

	if (access && !isExpired(access)) {
		const account = await fetchAccount(fetch, access);
		if (account) return { account, token: access };
	}
	if (refresh && !isExpired(refresh)) {
		const tokens = await refreshTokens(fetch, refresh);
		if (tokens) {
			const account = await fetchAccount(fetch, tokens.access_token);
			if (account) {
				setSession(cookies, tokens);
				return { account, token: tokens.access_token };
			}
		}
	}
	if (access || refresh) clearSession(cookies);
	return null;
}
