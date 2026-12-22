import { expect, type Page } from '@playwright/test';
import { adminToken, api, mailedToken, SCHOOL_DOMAIN, uniqueEmail } from './api';

export const PASSWORD = 'e2e-password-123';

/** Logs in through the login page and waits for the overview. */
export async function logIn(page: Page, email: string, password = PASSWORD) {
	await page.goto('/login');
	await page.getByLabel('Email address').fill(email);
	await page.getByLabel('Password').fill(password);
	await page.getByRole('button', { name: 'Log in' }).click();
	// Admins go on to their own overview.
	await expect(page).toHaveURL(/^[^/]+\/\/[^/]+\/(admin)?$/);
}

/**
 * Registers as the form does and confirms the address, as opening the mailed link would. Returns the account's id
 * (the API doesn't tell on registering).
 */
export async function registered(body: Record<string, unknown> & { email: string }) {
	await api('POST', '/accounts/register', { password: PASSWORD, tos_agreed: true, ...body });
	await api('POST', '/accounts/verify', { token: mailedToken(body.email, 'verify_email') });
	const { accounts } = await api<{ accounts: { id: string; email: string }[] }>(
		'GET',
		'/accounts',
		undefined,
		await adminToken()
	);
	return accounts.find((a) => a.email === body.email)!.id;
}

/** A parent account (school address, so approved once confirmed) and its access token for test data. */
export async function newParent(name = 'Sabine Krüger') {
	const email = uniqueEmail('parent', SCHOOL_DOMAIN);
	await registered({ privileges: 'user', name, email, gender: 'female' });
	const { access_token } = await api<{ access_token: string }>('POST', '/auth/login', {
		email,
		password: PASSWORD
	});
	return { email, token: access_token };
}

/** A tutor created by an admin (approved), with the terms accepted, and their access token. */
export async function newMember(name: string, public_bio = '') {
	const email = uniqueEmail('member');
	await api(
		'POST',
		'/accounts',
		{ privileges: 'member', name, email, password: PASSWORD, gender: 'male', year: 11, public_bio },
		await adminToken()
	);
	const { access_token } = await api<{ access_token: string }>('POST', '/auth/login', {
		email,
		password: PASSWORD
	});
	await api('POST', '/accounts/me/tos', undefined, access_token);
	return { email, token: access_token };
}

export async function subjectId(label: string) {
	const subjects = await api<{ id: string; label: string }[]>('GET', '/subjects');
	return subjects.find((s) => s.label === label)!.id;
}

/** A student with a published request, as the parent would have made it. */
export async function publicRequest(
	parentToken: string,
	subjects: { label: string; hours: number }[],
	student = 'Emil Krüger',
	public_info = ''
) {
	const { id: student_id } = await api<{ id: string }>(
		'POST',
		'/students',
		{ name: student, gender: 'male', year: 7 },
		parentToken
	);
	const request = await api<{ id: string }>(
		'POST',
		'/requests',
		{
			student_id,
			subjects: await Promise.all(
				subjects.map(async (s) => ({ subject_id: await subjectId(s.label), hours: s.hours }))
			),
			public_info
		},
		parentToken
	);
	await api(
		'PATCH',
		`/requests/${request.id}`,
		{ visibility_status: 'public' },
		await adminToken()
	);
	return request.id;
}

/** An offer by the member on the request, passed on to the parent by the school. */
export async function forwardedOffer(
	memberToken: string,
	requestId: string,
	subjects: { label: string; hours: number }[],
	price: number,
	additional_info = ''
) {
	const offer = await api<{ id: string }>(
		'POST',
		'/offers',
		{
			request_id: requestId,
			subjects: await Promise.all(
				subjects.map(async (s) => ({ subject_id: await subjectId(s.label), hours: s.hours }))
			),
			price,
			additional_info
		},
		memberToken
	);
	await api('POST', `/offers/${offer.id}/forward`, undefined, await adminToken());
	return offer.id;
}
