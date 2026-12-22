import { adminToken, api, uniqueRun } from './api';
import { expect, test } from './test';

type Legal = {
	imprint: string;
	privacy_school: string;
	terms_school: string;
	terms_version: number;
};

// Only the imprint and the privacy additions are changed here: new terms would make every other test's accounts
// accept again.
test('the legal pages are linked on every page, also logged out', async ({ page }) => {
	const before = await api<Legal>('GET', '/settings/legal');
	const run = uniqueRun();
	try {
		await api(
			'PATCH',
			'/settings/legal',
			{ imprint: '', privacy_school: `Logs are kept for 7 days.\nAsk ${run}.` },
			await adminToken()
		);
		await page.goto('/login');
		const legal = page.getByRole('navigation', { name: 'Legal' });
		await legal.getByRole('link', { name: 'Legal notice' }).click();
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('Legal notice');
		await expect(page.getByText("The school hasn't added its legal notice yet.")).toBeVisible();

		await legal.getByRole('link', { name: 'Privacy policy' }).click();
		await expect(page.getByRole('heading', { name: 'Cookies' })).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Added by the school' })).toBeVisible();
		await expect(page.getByText(`Ask ${run}.`)).toBeVisible();

		await legal.getByRole('link', { name: 'Terms of use' }).click();
		await expect(page.getByText(`Version ${before.terms_version}`)).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Your account' })).toBeVisible();

		// Registration opens both in a new tab, so nothing typed is lost.
		await page.goto('/register');
		await expect(page.getByRole('link', { name: 'privacy policy', exact: true })).toHaveAttribute(
			'target',
			'_blank'
		);
	} finally {
		await api(
			'PATCH',
			'/settings/legal',
			{ imprint: before.imprint, privacy_school: before.privacy_school },
			await adminToken()
		);
	}
});
