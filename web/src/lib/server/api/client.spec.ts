import { expect, test, vi } from 'vitest';
import { createApi } from './client';

vi.mock('$app/env/private', () => ({ API_URL: 'http://api.test' }));

test('calls the configured API and returns the parsed body', async () => {
	const fetch = vi.fn<typeof globalThis.fetch>(() =>
		Promise.resolve(Response.json({ lesson_minutes: 45 }))
	);

	const { data } = await createApi(fetch).GET('/api/v1/settings/public');

	expect((fetch.mock.calls[0][0] as Request).url).toBe('http://api.test/api/v1/settings/public');
	expect(data?.lesson_minutes).toBe(45);
});

test('returns API errors instead of throwing', async () => {
	const fetch = () => Promise.resolve(Response.json({ detail: 'nope' }, { status: 403 }));

	const { data, error, response } = await createApi(fetch).GET('/api/v1/settings/public');

	expect(data).toBeUndefined();
	expect(error).toEqual({ detail: 'nope' });
	expect(response.status).toBe(403);
});
