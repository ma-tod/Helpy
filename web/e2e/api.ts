import { API, e2eAdmin } from '../playwright.config';

/** Direct API calls for test data; the tests themselves only use the website. */
export async function api<T>(
	method: string,
	path: string,
	body?: unknown,
	token?: string
): Promise<T> {
	const response = await fetch(`${API}/api/v1${path}`, {
		method,
		headers: {
			'Content-Type': 'application/json',
			...(token ? { Authorization: `Bearer ${token}` } : {})
		},
		body: body === undefined ? undefined : JSON.stringify(body)
	});
	if (!response.ok)
		throw new Error(`${method} ${path}: ${response.status} ${await response.text()}`);
	// Deleting answers without a body.
	return (response.status === 204 ? undefined : await response.json()) as T;
}

export async function adminToken(): Promise<string> {
	const { access_token } = await api<{ access_token: string }>('POST', '/auth/login', e2eAdmin);
	return access_token;
}

/**
 * Marks a test's own data, so its searches find nothing else. The time alone isn't enough: tests run in parallel
 * and may start in the same millisecond, and the addresses below contain the time too.
 */
export const uniqueRun = () => `${Date.now()}${Math.floor(1000 + Math.random() * 9000)}`;

/** A fresh address every time: all tests of a run share one database. */
export const uniqueEmail = (name: string, domain = 'outside.example.com') =>
	`${name}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@${domain}`;

/** Addresses on this domain are approved right away (set in global-setup.ts). */
export const SCHOOL_DOMAIN = 'school.example.com';
