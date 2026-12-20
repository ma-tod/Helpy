import { expect, test } from '@playwright/test';
import { adminToken, api } from './api';
import { logIn, newMember, newParent } from './helpers';

test('tutor reports a partnership, edits and withdraws it', async ({ page }) => {
	const member = await newMember('Jonas Weber');
	await logIn(page, member.email);

	await page.getByRole('link', { name: 'Partnerships', exact: true }).click();
	await page.getByRole('link', { name: 'Report partnership' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Report partnership');

	await page.getByRole('button', { name: 'Send report' }).click();
	await expect(page.getByLabel('Name')).toHaveAccessibleDescription('Please fill this in.');

	await page.getByLabel('Name').fill('Paul Neumann');
	await page.getByLabel('Gender').selectOption('male');
	await page.getByLabel('School year').selectOption({ label: 'Year 8' });
	await page.getByLabel('Subject').selectOption({ label: 'Maths' });
	await page.getByLabel('Note for your school').fill('Since September, Tuesdays.');
	await page.getByRole('button', { name: 'Send report' }).click();

	await expect(page.getByText('Report sent. Your school checks it now.')).toBeVisible();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Report: Paul Neumann');
	await expect(page.getByText('Waiting for review')).toBeVisible();

	await page.getByRole('link', { name: 'Edit' }).click();
	await page.getByLabel('School year').selectOption({ label: 'Year 9' });
	await page.getByRole('button', { name: 'Save changes' }).click();
	await expect(page.getByText('Report saved.')).toBeVisible();
	const history = page.locator('[data-slot=card]', { hasText: 'History' });
	await expect(history).toContainText('Report changed');
	await expect(history).toContainText('Year 8');

	await page.getByRole('link', { name: 'Reported' }).click();
	await expect(page.getByRole('link', { name: 'Reported (1)' })).toHaveAttribute(
		'aria-current',
		'page'
	);
	await page.getByRole('link', { name: 'Paul Neumann' }).click();

	await page.getByRole('button', { name: 'Withdraw' }).click();
	await page.getByRole('alertdialog').getByRole('button', { name: 'Withdraw' }).click();
	await expect(page.getByText('Report withdrawn.')).toBeVisible();
	await expect(page.getByRole('link', { name: 'Edit' })).toHaveCount(0);
});

test('an accepted report becomes a partnership', async ({ page }) => {
	const member = await newMember('Jonas Weber');
	const { id: subject } = (await api<{ id: string; label: string }[]>('GET', '/subjects')).find(
		(s) => s.label === 'Maths'
	)!;
	const draft = await api<{ id: string }>(
		'POST',
		'/partnership-drafts',
		{
			student_name: 'Nele Brandt',
			student_year: 6,
			student_gender: 'female',
			subjects: [{ subject_id: subject, hours: 1 }]
		},
		member.token
	);
	await api('POST', `/partnership-drafts/${draft.id}/accept`, {}, await adminToken());
	await logIn(page, member.email);

	await page.goto(`/partnerships/reports/${draft.id}`);
	await page.getByRole('link', { name: 'To the partnership' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Nele and Jonas');
	// The school created the student: no family to name.
	await expect(page.getByText('Family contact')).toHaveCount(0);
});

test('parents have no reports', async ({ page }) => {
	const parent = await newParent();
	await logIn(page, parent.email);
	await page.goto('/partnerships');
	await expect(page.getByRole('link', { name: 'Report partnership' })).toHaveCount(0);
	await expect(page.getByRole('link', { name: /Reported/ })).toHaveCount(0);
	await page.goto('/partnerships/report');
	await expect(page).toHaveURL('/');
});
