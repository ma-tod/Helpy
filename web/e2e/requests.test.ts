import { expect, test } from '@playwright/test';
import { api } from './api';
import { logIn, newParent } from './helpers';

test('parent asks for tutoring from a student card', async ({ page }) => {
	const { email, token } = await newParent();
	await api('POST', '/students', { name: 'Emil Krüger', gender: 'male', year: 7 }, token);
	await api('POST', '/students', { name: 'Lina Krüger', gender: 'female', year: 5 }, token);
	await logIn(page, email);

	await page.goto('/students');
	const emil = page.getByRole('heading', { name: 'Emil Krüger' }).locator('../../..');
	await emil.getByRole('link', { name: 'Ask for tutoring' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ask for tutoring');
	await expect(page.getByLabel('Emil Krüger')).toBeChecked();

	// No subject picked yet, then the same subject twice.
	await page.getByRole('button', { name: 'Send request' }).click();
	await expect(page.getByLabel('Subject')).toHaveAccessibleDescription('Please fill this in.');
	await page.getByLabel('Subject').selectOption({ label: 'Maths' });
	await page.getByRole('button', { name: 'Add subject' }).click();
	const second = page.getByLabel('Subject').nth(1);
	await second.selectOption({ label: 'Maths' });
	await page.getByRole('button', { name: 'Send request' }).click();
	await expect(second).toHaveAccessibleDescription('You picked this subject twice.');

	await second.selectOption({ label: 'German' });
	await page.getByRole('button', { name: 'More hours' }).first().click();
	await expect(page.getByRole('button', { name: 'Remove' })).toHaveCount(2);
	await page.getByLabel('Info text').fill('Fractions are still hard.');
	await page.getByRole('button', { name: 'Send request' }).click();

	await expect(page).toHaveURL('/requests');
	await expect(page.getByText('Your request is with the school now.')).toBeVisible();
	const card = page.getByRole('heading', { name: 'Emil Krüger' }).locator('../../..');
	await expect(card).toContainText('Open');
	await expect(card).toContainText('Maths 2 h still open');
	await expect(card).toContainText('German 1 h still open');
	await expect(card).toContainText('Fractions are still hard.');

	await page.goto('/students');
	await expect(emil).toContainText('1 open request: Maths and German');

	const { requests } = await api<{ requests: { subjects: { hours: number }[] }[] }>(
		'GET',
		'/requests?own=true',
		undefined,
		token
	);
	expect(requests[0].subjects.map((s) => s.hours)).toEqual([2, 1]);
});

test('without students the form points to adding one', async ({ page }) => {
	const { email } = await newParent();
	await logIn(page, email);
	await page.goto('/requests/new');
	await expect(page.getByText('Add a student first')).toBeVisible();
});

test('no requests yet: friendly empty list', async ({ page }) => {
	const { email } = await newParent();
	await logIn(page, email);
	await page.goto('/requests');
	await expect(page.getByText('No requests yet. Make the first one!')).toBeVisible();
	await page.getByRole('link', { name: 'Ask for tutoring' }).click();
	await expect(page).toHaveURL('/requests/new');
});
