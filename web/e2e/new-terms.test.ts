import { e2eAdmin } from '../playwright.config';
import { api } from './api';
import { logIn, newParent, PASSWORD } from './helpers';
import { expect, test } from './test';

type Legal = { imprint: string; terms_school: string; terms_version: number };

// Runs after every other test (project `new-terms`): from here on every account has to agree again.
test('admin edits the legal texts; new terms make everyone agree again', async ({
	page,
	browser
}) => {
	const parent = await newParent();
	const before = await api<Legal>('GET', '/settings/legal');

	await logIn(page, e2eAdmin.email, e2eAdmin.password);
	await page.goto('/admin/settings');
	const card = page.getByText(`Terms of use: version ${before.terms_version}`);
	await expect(card).toBeVisible();
	await page.getByRole('link', { name: 'Edit legal texts' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Legal texts');

	// The imprint is saved without asking.
	const imprint = page.getByRole('textbox', { name: "The school's text" }).first();
	await imprint.fill('Example School\nMain Street 1');
	await expect(imprint).toHaveAccessibleDescription(/28 of 10000 characters/);
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page.getByText('Legal texts saved.')).toBeVisible();
	expect((await api<Legal>('GET', '/settings/legal')).imprint).toBe(
		'Example School\nMain Street 1'
	);

	// Changed terms ask first; cancelling saves nothing.
	const terms = page.getByRole('textbox', { name: "The school's text" }).last();
	await terms.fill('Lessons take place at school.');
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	const dialog = page.getByRole('alertdialog');
	await expect(dialog).toContainText('Everyone has to agree again');
	await dialog.getByRole('button', { name: 'Cancel' }).click();
	expect((await api<Legal>('GET', '/settings/legal')).terms_version).toBe(before.terms_version);

	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await dialog.getByRole('button', { name: 'Save new version' }).click();
	// The admin agrees first, like everyone else.
	await expect(page).toHaveURL('/terms/accept');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('The terms of use have changed');
	await expect(page.getByText(`Version ${before.terms_version + 1}`)).toBeVisible();
	await expect(page.getByText('Lessons take place at school.')).toBeVisible();
	await page.getByLabel('I have read the terms of use and agree.').check();
	await page.getByRole('button', { name: 'Agree and continue' }).click();
	await expect(page).toHaveURL('/admin');

	const other = await browser.newPage();
	await other.goto('/login');
	await other.getByLabel('Email address').fill(parent.email);
	await other.getByLabel('Password').fill(PASSWORD);
	await other.getByRole('button', { name: 'Log in' }).click();
	await expect(other).toHaveURL('/terms/accept');
	await expect(other.getByRole('heading', { level: 1 })).toHaveText(
		'The terms of use have changed'
	);
});
