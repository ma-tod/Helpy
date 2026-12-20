import { e2eAdmin } from '../playwright.config';
import { adminToken, api } from './api';
import { logIn, newParent, publicRequest } from './helpers';
import { expect, test } from './test';

test('admin finds students, also those without a parent account', async ({ page }) => {
	const run = Date.now();
	const parent = await newParent(`Sabine ${run}`);
	await publicRequest(parent.token, [{ label: 'Maths', hours: 1 }], `Emil ${run}`);
	await api(
		'POST',
		'/students',
		{ name: `Nele ${run}`, gender: 'female', year: 6, email: `nele-${run}@outside.example.com` },
		await adminToken()
	);

	await logIn(page, e2eAdmin.email, e2eAdmin.password);
	await page
		.getByRole('navigation', { name: 'Main menu' })
		.getByRole('link', { name: 'Students' })
		.click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Students');
	// The parent finds the student too.
	await page.getByRole('searchbox').fill(`sabine ${run}`);
	await expect(page.getByRole('rowheader')).toHaveCount(1);
	const emil = page.getByRole('row', { name: `Emil ${run}` });
	await expect(emil).toContainText('Year 7');
	await expect(emil.getByRole('cell')).toHaveText([`Sabine ${run}`, '0', '1']);

	await page.getByRole('searchbox').fill(String(run));
	await expect(page.getByRole('rowheader')).toHaveCount(2);
	await page.getByRole('link', { name: 'Without a parent account (1)' }).click();
	await expect(page.getByRole('rowheader')).toContainText([`Nele ${run}`]);
	await expect(page.getByRole('cell').first()).toHaveText('The school');

	// Cards on a phone, without scrolling sideways.
	await page.setViewportSize({ width: 390, height: 844 });
	await expect(page.getByRole('listitem').filter({ hasText: `Nele ${run}` })).toBeVisible();
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});
