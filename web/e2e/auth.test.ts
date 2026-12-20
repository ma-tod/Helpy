import type { Page } from '@playwright/test';
import { e2eAdmin } from '../playwright.config';
import { adminToken, api, SCHOOL_DOMAIN, uniqueEmail } from './api';
import { expect, test } from './test';

const PASSWORD = 'e2e-password-123';

async function logIn(page: Page, email: string, password = PASSWORD) {
	await page.getByLabel('Email address').fill(email);
	await page.getByLabel('Password').fill(password);
	await page.getByRole('button', { name: 'Log in' }).click();
}

async function fillAboutYou(page: Page, email: string) {
	await page.getByLabel('Name').fill('Jonas Weber');
	await page.getByLabel('Gender').selectOption('male');
	await page.getByLabel('Email address').fill(email);
	await page.getByLabel('Password').fill(PASSWORD);
}

test('app pages need a login and lead back to where you wanted to go', async ({ page }) => {
	await page.goto('/admin?tab=new');
	await expect(page).toHaveURL(/\/login\?redirectTo=%2Fadmin%3Ftab%3Dnew$/);

	await logIn(page, e2eAdmin.email, 'wrong-password');
	await expect(page.getByRole('alert')).toContainText('Email or password is wrong');
	await expect(page.getByLabel('Email address')).toHaveValue(e2eAdmin.email);

	await logIn(page, e2eAdmin.email, e2eAdmin.password);
	await expect(page).toHaveURL('/admin?tab=new');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^Hi, /);
});

test('school address: registered, logged in right away, then logged out', async ({ page }) => {
	await page.goto('/register');
	await page.getByText('Find tutoring').click();
	await expect(page.getByLabel('School year')).toBeHidden();
	await fillAboutYou(page, uniqueEmail('parent', SCHOOL_DOMAIN));
	await page.getByLabel('I agree to the terms of use.').check();
	await page.getByRole('button', { name: 'Create account' }).click();

	await expect(page).toHaveURL('/');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Hi, Jonas');

	await page.getByRole('button', { name: 'Log out' }).click();
	await expect(page).toHaveURL('/login');
	await page.goto('/');
	await expect(page).toHaveURL(/\/login/);
});

test('tutor waits for approval and cannot log in yet', async ({ page }) => {
	const email = uniqueEmail('tutor');
	await page.goto('/register');
	await fillAboutYou(page, email);
	await page.getByLabel('School year').selectOption('11');
	await page.getByLabel('Price per hour (optional)').fill('10,50');
	await page.getByText('Maths').click();
	await page.getByLabel('Your application (optional)').fill('I am in 11b and good at maths.');
	await page.getByLabel('I agree to the terms of use.').check();
	await page.getByRole('button', { name: 'Create account' }).click();

	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Almost done');
	await expect(page.getByText(email)).toBeVisible();

	// The application reaches the school (admins only).
	const token = await adminToken();
	const { accounts } = await api<{ accounts: { email: string; application: string }[] }>(
		'GET',
		'/accounts?approval_status=pending',
		undefined,
		token
	);
	expect(accounts.find((a) => a.email === email)?.application).toBe(
		'I am in 11b and good at maths.'
	);

	await page.getByRole('link', { name: 'Go to login' }).click();
	await logIn(page, email);
	await expect(page.getByRole('alert')).toContainText("isn't approved yet");
});

test('registration keeps the input and marks the problems', async ({ page }) => {
	const email = uniqueEmail('taken', SCHOOL_DOMAIN);
	await api('POST', '/accounts/register', {
		privileges: 'user',
		name: 'Already There',
		email,
		password: PASSWORD,
		gender: 'female',
		tos_agreed: true
	});

	await page.goto('/register');
	await page.getByText('Find tutoring').click();
	await fillAboutYou(page, email);
	await page.getByLabel('Password').fill('short');
	await page.getByRole('button', { name: 'Create account' }).click();

	await expect(page.getByRole('alert')).toHaveText('Please check the marked fields.');
	await expect(page.getByLabel('Password')).toHaveAccessibleDescription(/too short/);
	await expect(page.getByText('Please accept the terms of use.')).toBeVisible();
	await expect(page.getByLabel('Name')).toHaveValue('Jonas Weber');
	await expect(page.getByText('Find tutoring')).toBeVisible();
	await expect(page.getByLabel('School year')).toBeHidden();

	await page.getByLabel('Password').fill(PASSWORD);
	await page.getByLabel('I agree to the terms of use.').check();
	await page.getByRole('button', { name: 'Create account' }).click();
	await expect(page.getByLabel('Email address')).toHaveAccessibleDescription(
		/already is an account/
	);
});

test('account created by an admin has to accept the terms first', async ({ page }) => {
	const email = uniqueEmail('created');
	await api(
		'POST',
		'/accounts',
		{ privileges: 'user', name: 'Mira Schulz', email, password: PASSWORD, gender: 'female' },
		await adminToken()
	);

	await page.goto('/login');
	await logIn(page, email);
	await expect(page).toHaveURL('/terms/accept');
	await page.goto('/');
	await expect(page).toHaveURL('/terms/accept');

	await page.getByRole('button', { name: 'Agree and continue' }).click();
	await expect(page).toHaveURL('/terms/accept');
	await page.getByLabel('I have read the terms of use and agree.').check();
	await page.getByRole('button', { name: 'Agree and continue' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Hi, Mira');
});
