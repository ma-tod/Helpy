import { expect, type Page } from '@playwright/test';
import { api, SCHOOL_DOMAIN, uniqueEmail } from './api';

export const PASSWORD = 'e2e-password-123';

/** Logs in through the login page and waits for the overview. */
export async function logIn(page: Page, email: string) {
	await page.goto('/login');
	await page.getByLabel('Email address').fill(email);
	await page.getByLabel('Password').fill(PASSWORD);
	await page.getByRole('button', { name: 'Log in' }).click();
	await expect(page).toHaveURL('/');
}

/** A parent account (school address, so approved right away) and its access token for test data. */
export async function newParent(name = 'Sabine Krüger') {
	const email = uniqueEmail('parent', SCHOOL_DOMAIN);
	await api('POST', '/accounts/register', {
		privileges: 'user',
		name,
		email,
		password: PASSWORD,
		gender: 'female',
		tos_agreed: true
	});
	const { access_token } = await api<{ access_token: string }>('POST', '/auth/login', {
		email,
		password: PASSWORD
	});
	return { email, token: access_token };
}
