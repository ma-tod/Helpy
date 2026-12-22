import type { RequestEvent } from '@sveltejs/kit';
import { expect, test, vi } from 'vitest';

vi.mock('$app/env/private', () => ({ API_URL: 'http://api.test' }));
const { handleFetch } = await import('./hooks.server');

async function sent(url: string, headers: Record<string, string> = {}) {
	// Answers with the header it got.
	const fetch = (input: RequestInfo | URL) =>
		Promise.resolve(new Response((input as Request).headers.get('x-forwarded-for')));
	const event = { getClientAddress: () => '203.0.113.7' } as RequestEvent;
	const response = await handleFetch({ event, request: new Request(url, { headers }), fetch });
	return response.text();
}

test('API calls carry the browser IP, a value of its own is replaced', async () => {
	expect(await sent('http://api.test/api/v1/auth/login')).toBe('203.0.113.7');
	expect(await sent('http://api.test/api/v1/auth/login', { 'x-forwarded-for': '10.0.0.1' })).toBe(
		'203.0.113.7'
	);
});

test('other addresses get no IP', async () => {
	expect(await sent('http://api.test.example/x')).toBe('');
});
