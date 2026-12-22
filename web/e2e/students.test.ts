import { adminToken, api, uniqueEmail } from './api';
import { logIn, newParent, PASSWORD } from './helpers';
import { expect, test } from './test';

test('parent adds, edits and deletes a student', async ({ page }) => {
	const { email } = await newParent();
	await logIn(page, email);
	await page.goto('/students');

	// Adding: errors first, then the card.
	await page.getByRole('button', { name: 'Add student' }).click();
	const dialog = page.getByRole('dialog');
	await expect(dialog.getByLabel('Link to my account')).toBeHidden();
	await dialog.getByRole('button', { name: 'Add student' }).click();
	await expect(dialog.getByLabel('Name')).toHaveAccessibleDescription('Please fill this in.');
	await dialog.getByLabel('Name').fill('Emil Krüger');
	await dialog.getByLabel('Gender').selectOption('male');
	await dialog.getByLabel('School year').selectOption('7');
	await dialog.getByRole('button', { name: 'Add student' }).click();
	await expect(dialog).toBeHidden();
	await expect(page.getByText('Emil Krüger was added.')).toBeVisible();
	const card = page.getByRole('heading', { name: 'Emil Krüger' }).locator('../../..');
	await expect(card).toContainText('Year 7');
	await expect(card).toContainText('Not given');
	await expect(card).toContainText('No open request yet.');

	// Editing starts with the student's data.
	await card.getByRole('button', { name: 'Edit' }).click();
	await expect(dialog.getByRole('heading', { name: 'Edit student' })).toBeVisible();
	await expect(dialog.getByLabel('Name')).toHaveValue('Emil Krüger');
	await dialog.getByLabel('School year').selectOption('8');
	await dialog.getByLabel('Email address (optional)').fill('emil@school.example.com');
	await dialog.getByRole('button', { name: 'Save' }).click();
	await expect(page.getByText('Your changes are saved.')).toBeVisible();
	await expect(card).toContainText('Year 8');
	await expect(card).toContainText('emil@school.example.com');

	// Emptied, the address is gone again.
	await card.getByRole('button', { name: 'Edit' }).click();
	await dialog.getByLabel('Email address (optional)').fill('');
	await dialog.getByRole('button', { name: 'Save' }).click();
	await expect(dialog).toBeHidden();
	await expect(card).not.toContainText('emil@school.example.com');
	await expect(card).toContainText('Not given');

	// Deleting asks first.
	await card.getByRole('button', { name: 'Delete Emil Krüger' }).click();
	const confirm = page.getByRole('alertdialog');
	await expect(confirm).toContainText("This can't be undone.");
	await confirm.getByRole('button', { name: 'Keep' }).click();
	await expect(confirm).toBeHidden();
	await expect(card).toBeVisible();
	await card.getByRole('button', { name: 'Delete Emil Krüger' }).click();
	await confirm.getByRole('button', { name: 'Delete Emil' }).click();
	await expect(page.getByText('Emil Krüger was deleted.')).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Emil Krüger' })).toBeHidden();
});

test('teachers can link a new student to their account', async ({ page }) => {
	const email = uniqueEmail('teacher');
	await api(
		'POST',
		'/accounts',
		{ privileges: 'teacher', name: 'Petra Hoffmann', email, password: PASSWORD, gender: 'female' },
		await adminToken()
	);
	const { access_token } = await api<{ access_token: string }>('POST', '/auth/login', {
		email,
		password: PASSWORD
	});
	await api('POST', '/accounts/me/tos', undefined, access_token);
	await logIn(page, email);

	await page.goto('/students');
	await page.getByRole('button', { name: 'Add student' }).click();
	await expect(page.getByRole('dialog').getByLabel('Link to my account')).toBeVisible();
});

test('tutors have no student list', async ({ page }) => {
	const email = uniqueEmail('tutor');
	await api(
		'POST',
		'/accounts',
		{
			privileges: 'member',
			name: 'Jonas Weber',
			email,
			password: PASSWORD,
			gender: 'male',
			year: 11
		},
		await adminToken()
	);
	const { access_token } = await api<{ access_token: string }>('POST', '/auth/login', {
		email,
		password: PASSWORD
	});
	await api('POST', '/accounts/me/tos', undefined, access_token);
	await logIn(page, email);

	await page.goto('/students');
	await expect(page).toHaveURL('/');
});
