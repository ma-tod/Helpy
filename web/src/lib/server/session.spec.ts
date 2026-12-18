import type { Cookies } from '@sveltejs/kit';
import { describe, expect, test, vi } from 'vitest';
import type { Tokens } from './api/client';
import { guard, safeRedirect } from './guard';
import { ACCESS_COOKIE, REFRESH_COOKIE, isExpired, loadSession, tokenExpiry } from './session';

vi.mock('$app/env/private', () => ({ API_URL: 'http://api.test' }));

const jwt = (payload: object) =>
	['e30', Buffer.from(JSON.stringify(payload)).toString('base64url'), 'sig'].join('.');

describe('tokens', () => {
	test('reads the expiry', () => expect(tokenExpiry(jwt({ exp: 1700 }))).toBe(1700));
	test('broken tokens have no expiry', () => {
		expect(tokenExpiry('garbage')).toBeNull();
		expect(tokenExpiry(jwt({}))).toBeNull();
	});
	test('expires a little early', () => {
		expect(isExpired(jwt({ exp: 1000 }), 980)).toBe(false);
		expect(isExpired(jwt({ exp: 1000 }), 995)).toBe(true);
		expect(isExpired('garbage', 0)).toBe(true);
	});
});

describe('guard', () => {
	const url = new URL('http://site.test/partnerships?tab=ended');
	const account = (privileges: string, tos_agreed = true) =>
		({ privileges, tos_agreed }) as Parameters<typeof guard>[1];

	test('app pages need a login and remember where you wanted to go', () => {
		expect(guard('/(app)/partnerships', null, url)).toBe(
			'/login?redirectTo=%2Fpartnerships%3Ftab%3Dended'
		);
	});
	test('app pages need accepted terms', () => {
		expect(guard('/(app)', account('user', false), url)).toBe('/terms/accept');
	});
	test('admin pages only for admins', () => {
		expect(guard('/(app)/admin', account('member'), url)).toBe('/');
		expect(guard('/(app)/admin', account('admin'), url)).toBeNull();
	});
	test('parent screens only for users and teachers', () => {
		expect(guard('/(app)/(parent)/students', account('member'), url)).toBe('/');
		expect(guard('/(app)/(parent)/students', account('admin'), url)).toBe('/');
		expect(guard('/(app)/(parent)/students', account('teacher'), url)).toBeNull();
	});
	test('tutor screens only for members', () => {
		expect(guard('/(app)/(member)/find-requests', account('user'), url)).toBe('/');
		expect(guard('/(app)/(member)/find-requests', account('admin'), url)).toBe('/');
		expect(guard('/(app)/(member)/find-requests', account('member'), url)).toBeNull();
	});
	test('login and registration only when logged out', () => {
		expect(guard('/(auth)/login', account('user'), url)).toBe('/');
		expect(guard('/(auth)/login', null, url)).toBeNull();
	});
	test('accepting the terms only while they are open', () => {
		expect(guard('/terms/accept', null, url)).toBe('/login');
		expect(guard('/terms/accept', account('user'), url)).toBe('/');
		expect(guard('/terms/accept', account('user', false), url)).toBeNull();
	});
	test('public pages and unknown routes are open', () => {
		expect(guard('/terms', null, url)).toBeNull();
		expect(guard(null, null, url)).toBeNull();
	});
});

test.each([
	['/requests?x=1', '/requests?x=1'],
	[null, '/'],
	['https://evil.test', '/'],
	['//evil.test', '/'],
	['/\\evil.test', '/']
])('safeRedirect(%s)', (target, expected) => {
	expect(safeRedirect(target)).toBe(expected);
});

describe('loadSession', () => {
	const now = Date.now() / 1000;
	const fresh = (sub: string) => jwt({ sub, exp: now + 600 });
	const stale = jwt({ sub: 'old', exp: now - 60 });
	const account = { id: '1', name: 'Mira', tos_agreed: true };

	function cookieJar(initial: Record<string, string>) {
		const jar = new Map(Object.entries(initial));
		return {
			jar,
			cookies: {
				get: (name: string) => jar.get(name),
				set: (name: string, value: string) => void jar.set(name, value),
				delete: (name: string) => void jar.delete(name)
			} as unknown as Cookies
		};
	}

	/** Fake API: `/accounts/me` accepts only `validAccess`, `/auth/refresh` only `validRefresh`. */
	function fakeApi(validAccess: string[], validRefresh: string[], newTokens?: Tokens) {
		return vi.fn((request: Request) => {
			const token = request.headers.get('Authorization')?.replace('Bearer ', '') ?? '';
			const json = (status: number, body: unknown) =>
				new Response(JSON.stringify(body), {
					status,
					headers: { 'Content-Type': 'application/json' }
				});
			if (request.url.endsWith('/accounts/me')) {
				return Promise.resolve(validAccess.includes(token) ? json(200, account) : json(401, {}));
			}
			return Promise.resolve(validRefresh.includes(token) ? json(200, newTokens) : json(401, {}));
		}) as unknown as typeof fetch;
	}

	test('valid access token: no refresh', async () => {
		const access = fresh('a');
		const { cookies, jar } = cookieJar({ [ACCESS_COOKIE]: access, [REFRESH_COOKIE]: fresh('r') });
		const fetch = fakeApi([access], []);

		expect(await loadSession(cookies, fetch)).toEqual({ account, token: access });
		expect(fetch).toHaveBeenCalledTimes(1);
		expect(jar.get(ACCESS_COOKIE)).toBe(access);
	});

	test('expired access token is renewed with the refresh token', async () => {
		const refresh = fresh('r');
		const tokens = { access_token: fresh('a2'), refresh_token: fresh('r2') };
		const { cookies, jar } = cookieJar({ [ACCESS_COOKIE]: stale, [REFRESH_COOKIE]: refresh });

		const session = await loadSession(cookies, fakeApi([tokens.access_token], [refresh], tokens));
		expect(session?.token).toBe(tokens.access_token);
		expect(jar.get(ACCESS_COOKIE)).toBe(tokens.access_token);
		expect(jar.get(REFRESH_COOKIE)).toBe(tokens.refresh_token);
	});

	test('nothing works: logged out and cookies removed', async () => {
		const { cookies, jar } = cookieJar({ [ACCESS_COOKIE]: fresh('a'), [REFRESH_COOKIE]: stale });

		expect(await loadSession(cookies, fakeApi([], []))).toBeNull();
		expect(jar.size).toBe(0);
	});

	test('API down: error instead of a silent logout', async () => {
		const { cookies } = cookieJar({ [ACCESS_COOKIE]: fresh('a') });
		const fetch = vi.fn(() => Promise.resolve(new Response('', { status: 500 })));

		await expect(loadSession(cookies, fetch)).rejects.toThrow();
	});
});
