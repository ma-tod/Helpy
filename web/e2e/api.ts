import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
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
	// Deleting and asking for a mail answer without a body.
	return ([202, 204].includes(response.status) ? undefined : await response.json()) as T;
}

/**
 * A token as the mail to `email` would carry it (the tests send no mails): stored by the API's own code, see
 * `issue_token.py`. Needs the Python the API runs with (`PYTHON`).
 */
export function mailedToken(email: string, purpose: 'verify_email' | 'reset_password'): string {
	return execFileSync(
		process.env.PYTHON ?? 'python',
		[resolve('e2e/issue_token.py'), email, purpose],
		{ cwd: resolve('../api'), encoding: 'utf-8' }
	).trim();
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
