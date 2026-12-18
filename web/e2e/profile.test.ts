import { expect, test } from '@playwright/test';
import { logIn, newParent, PASSWORD } from './helpers';

test('parent edits the profile and changes the password', async ({ page }) => {
	const { email } = await newParent();
	await logIn(page, email);
	await page.getByRole('link', { name: /Sabine Krüger/ }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('My profile');
	await expect(page.getByText(email)).toBeVisible();
	await expect(page.getByText('Approved')).toBeVisible();

	// Details: the new name shows up in the menu too.
	await page.getByLabel('Name').fill('Sabine Krüger-Lang');
	await page.getByLabel('Short description (optional)').fill('Mother of two.');
	await page.getByLabel('Info for the school (optional)').fill('Please email, not phone.');
	await page.getByRole('button', { name: 'Save changes' }).click();
	await expect(page.getByText('Changes saved.')).toBeVisible();
	await expect(page.getByRole('link', { name: /Sabine Krüger-Lang/ })).toBeVisible();
	await page.reload();
	await expect(page.getByLabel('Short description (optional)')).toHaveValue('Mother of two.');
	await expect(page.getByLabel('Info for the school (optional)')).toHaveValue(
		'Please email, not phone.'
	);

	// Password: the old one is checked, the new one needs 8 characters.
	await page.getByLabel('Old password').fill('wrong-password');
	await page.getByLabel('New password').fill('short');
	await page.getByRole('button', { name: 'Change password' }).click();
	await expect(page.getByLabel('New password')).toHaveAccessibleDescription(/too short/);
	await page.getByLabel('Old password').fill('wrong-password');
	await page.getByLabel('New password').fill('new-password-456');
	await page.getByRole('button', { name: 'Change password' }).click();
	await expect(page.getByLabel('Old password')).toHaveAccessibleDescription(
		"That isn't your current password."
	);
	await expect(page.getByLabel('Old password')).toHaveValue('');
	await page.getByLabel('Old password').fill(PASSWORD);
	await page.getByLabel('New password').fill('new-password-456');
	await page.getByRole('button', { name: 'Change password' }).click();
	await expect(page.getByText('Password changed.')).toBeVisible();

	// Logging in again needs the new password.
	await page.getByRole('button', { name: 'Log out' }).click();
	await page.goto('/login');
	await page.getByLabel('Email address').fill(email);
	await page.getByLabel('Password').fill('new-password-456');
	await page.getByRole('button', { name: 'Log in' }).click();
	await expect(page).toHaveURL('/');
});
