import { adminToken, api, uniqueEmail } from './api';
import { logIn, newMember, newParent, PASSWORD, subjectId } from './helpers';
import { expect, test } from './test';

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

test('tutor changes year, price and subjects', async ({ page }) => {
	const { email, token } = await newMember('Jonas Weber');
	const me = () =>
		api<{ year: number | null; price: number; subjects: string[] }>(
			'GET',
			'/accounts/me',
			undefined,
			token
		);
	const [maths, german] = [await subjectId('Maths'), await subjectId('German')];
	await api('PATCH', '/accounts/me', { subjects: [maths], price: 8 }, token);

	await logIn(page, email);
	await page.goto('/profile');
	await expect(page.getByLabel('School year')).toHaveValue('11');
	await expect(page.getByLabel('Price per hour (optional)')).toHaveValue('8');
	await expect(page.getByLabel('Maths')).toBeChecked();

	await page.getByLabel('School year').selectOption('12');
	await page.getByLabel('Maths').uncheck();
	await page.getByLabel('German').check();
	await page.getByLabel('Price per hour (optional)').fill('abc');
	await page.getByRole('button', { name: 'Save changes' }).click();
	await expect(page.getByLabel('Price per hour (optional)')).toHaveAttribute(
		'aria-invalid',
		'true'
	);
	await page.getByLabel('Price per hour (optional)').fill('10,50');
	await page.getByRole('button', { name: 'Save changes' }).click();
	await expect(page.getByText('Changes saved.')).toBeVisible();
	expect(await me()).toMatchObject({ year: 12, price: 10.5, subjects: [german] });

	// An emptied price is removed.
	await page.reload();
	await expect(page.getByLabel('German')).toBeChecked();
	await page.getByLabel('Price per hour (optional)').fill('');
	await page.getByRole('button', { name: 'Save changes' }).click();
	await expect(page.getByText('Changes saved.')).toBeVisible();
	expect(await me()).toMatchObject({ year: 12, price: 0, subjects: [german] });

	// Left the school, still tutoring: no year, shown as external.
	await page.reload();
	await page.getByLabel('School year').selectOption('External (not at the school)');
	await page.getByRole('button', { name: 'Save changes' }).click();
	await expect(page.getByText('Changes saved.')).toBeVisible();
	expect(await me()).toMatchObject({ year: null });
	await page.reload();
	await expect(page.getByLabel('School year')).toHaveValue('0');
});

test('teacher changes only the subjects', async ({ page }) => {
	const email = uniqueEmail('teacher');
	await api(
		'POST',
		'/accounts',
		{ privileges: 'teacher', name: 'Petra Vogel', email, password: PASSWORD, gender: 'female' },
		await adminToken()
	);
	const { access_token } = await api<{ access_token: string }>('POST', '/auth/login', {
		email,
		password: PASSWORD
	});
	await api('POST', '/accounts/me/tos', undefined, access_token);

	await logIn(page, email);
	await page.goto('/profile');
	await expect(page.getByLabel('School year')).toHaveCount(0);
	await expect(page.getByLabel('Price per hour (optional)')).toHaveCount(0);
	await page.getByLabel('Maths').check();
	await page.getByRole('button', { name: 'Save changes' }).click();
	await expect(page.getByText('Changes saved.')).toBeVisible();
	await page.reload();
	await expect(page.getByLabel('Maths')).toBeChecked();
});

test('a subject the school turned off stays when saving something else', async ({ page }) => {
	const { email, token } = await newMember('Mira Yilmaz');
	const admin = await adminToken();
	const label = `Old subject ${Date.now()}`;
	const { id } = await api<{ id: string }>('POST', '/subjects', { label }, admin);
	const subjects = [await subjectId('Maths'), id];
	await api('PATCH', '/accounts/me', { subjects }, token);
	await api('PATCH', `/subjects/${id}`, { active: false }, admin);

	await logIn(page, email);
	await page.goto('/profile');
	await expect(page.getByLabel('Maths')).toBeChecked();
	await expect(page.getByLabel(label)).toHaveCount(0);
	await page.getByLabel('Short description (optional)').fill('I like numbers.');
	await page.getByRole('button', { name: 'Save changes' }).click();
	await expect(page.getByText('Changes saved.')).toBeVisible();
	const me = await api<{ subjects: string[] }>('GET', '/accounts/me', undefined, token);
	expect(me).toMatchObject({ public_bio: 'I like numbers.', subjects });
});
