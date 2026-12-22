import type { Page } from '@playwright/test';
import { e2eAdmin } from '../playwright.config';
import { adminToken, api, mailedToken, SCHOOL_DOMAIN, uniqueEmail } from './api';
import { newParent } from './helpers';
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

test('school address: registered, confirmed, then logged in and out', async ({ page }) => {
	const email = uniqueEmail('parent', SCHOOL_DOMAIN);
	await page.goto('/register');
	await page.getByText('Find tutoring').click();
	await expect(page.getByLabel('School year')).toBeHidden();
	await fillAboutYou(page, email);
	await page.getByLabel('I agree to the terms of use.').check();
	await page.getByRole('button', { name: 'Create account' }).click();

	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Almost done');
	await expect(page.getByText(`We've sent a link to ${email}.`)).toBeVisible();

	// The link from the mail.
	await page.goto(`/verify?token=${mailedToken(email, 'verify_email')}`);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText("You're ready to go");
	await page.getByRole('link', { name: 'Log in' }).click();
	await logIn(page, email);
	await expect(page).toHaveURL('/');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Hi, Jonas');

	await page.getByRole('button', { name: 'Log out' }).click();
	await expect(page).toHaveURL('/login');
	await page.goto('/');
	await expect(page).toHaveURL(/\/login/);
});

test('tutor confirms the address, then waits for approval', async ({ page }) => {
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

	// The application reaches the school (admins only), the address isn't confirmed yet.
	const token = await adminToken();
	const { accounts } = await api<{
		accounts: { email: string; application: string; email_verified: boolean }[];
	}>('GET', '/accounts?approval_status=pending', undefined, token);
	const account = accounts.find((a) => a.email === email);
	expect(account?.application).toBe('I am in 11b and good at maths.');
	expect(account?.email_verified).toBe(false);

	await page.goto(`/verify?token=${mailedToken(email, 'verify_email')}`);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Email address confirmed');
	await page.getByRole('link', { name: 'Back to login' }).click();
	await logIn(page, email);
	await expect(page.getByRole('alert')).toContainText("isn't ready yet");
});

test('a broken link offers a new one, sent to any address alike', async ({ page }) => {
	await page.goto('/verify?token=not-a-real-token');
	await expect(page.getByRole('alert')).toContainText("This link doesn't work (any more)");
	await page.getByRole('link', { name: 'Send the confirmation link again' }).click();

	await page.getByLabel('Email address').fill('nobody@outside.example.com');
	await page.getByRole('button', { name: 'Send link' }).click();
	await expect(page.getByRole('status')).toContainText(
		'If there is an account with nobody@outside.example.com'
	);
});

test('"send again" right after registering', async ({ page }) => {
	const email = uniqueEmail('again', SCHOOL_DOMAIN);
	await page.goto('/register');
	await page.getByText('Find tutoring').click();
	await fillAboutYou(page, email);
	await page.getByLabel('I agree to the terms of use.').check();
	await page.getByRole('button', { name: 'Create account' }).click();
	await page.getByRole('button', { name: 'Send again' }).click();

	await expect(page).toHaveURL('/verify/resend');
	await expect(page.getByRole('status')).toContainText(`If there is an account with ${email}`);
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

	// A taken address looks like any other: the mail tells its holder.
	await page.getByLabel('Password').fill(PASSWORD);
	await page.getByLabel('I agree to the terms of use.').check();
	await page.getByRole('button', { name: 'Create account' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Almost done');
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

test('forgot password: a mailed link sets a new one, once', async ({ page }) => {
	const { email } = await newParent('Lena Wolf');
	await page.goto('/login');
	await page.getByRole('link', { name: 'Forgot your password?' }).click();
	await expect(page).toHaveURL('/forgot-password');
	await page.getByLabel('Email address').fill(email);
	await page.getByRole('button', { name: 'Send link' }).click();
	await expect(page.getByRole('status')).toContainText(`If there is an account with ${email}`);

	const link = `/reset-password?token=${mailedToken(email, 'reset_password')}`;
	await page.goto(link);
	await page.getByLabel('New password', { exact: true }).fill('short');
	await page.getByRole('button', { name: 'Save password' }).click();
	await expect(page.getByLabel('New password', { exact: true })).toHaveAccessibleDescription(
		/too short/
	);

	await page.getByLabel('New password', { exact: true }).fill('a-new-password-456');
	await page.getByLabel('Repeat new password').fill('a-new-password-465');
	await page.getByRole('button', { name: 'Save password' }).click();
	await expect(page.getByLabel('Repeat new password')).toHaveAccessibleDescription(/not the same/);
	// Both are emptied after a failed try; waiting for that, or the next fill gets lost.
	await expect(page.getByLabel('New password', { exact: true })).toHaveValue('');

	await page.getByLabel('New password', { exact: true }).fill('a-new-password-456');
	await page.getByLabel('Repeat new password').fill('a-new-password-456');
	await page.getByRole('button', { name: 'Show password' }).click();
	await expect(page.getByLabel('Repeat new password')).toHaveAttribute('type', 'text');
	await page.getByRole('button', { name: 'Save password' }).click();
	await expect(page).toHaveURL('/login?password=changed');
	await expect(page.getByRole('status')).toHaveText(/Password changed/);
	await logIn(page, email, 'a-new-password-456');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Hi, Lena');

	// The link only works once.
	await page.context().clearCookies();
	await page.goto(link);
	await page.getByLabel('New password', { exact: true }).fill('another-password-789');
	await page.getByLabel('Repeat new password').fill('another-password-789');
	await page.getByRole('button', { name: 'Save password' }).click();
	await expect(page.getByRole('alert')).toContainText("This link doesn't work (any more)");
	await page.getByRole('link', { name: 'Ask for a new link' }).click();
	await expect(page).toHaveURL('/forgot-password');
});
