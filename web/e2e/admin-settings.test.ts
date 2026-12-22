import { e2eAdmin } from '../playwright.config';
import { adminToken, api, uniqueRun } from './api';
import { logIn } from './helpers';
import { expect, test } from './test';

type Flags = {
	outside_account_email_domains: string[];
	event_visibility: Record<string, string[]>;
	min_year: number;
	max_year: number;
	reminder_interval_days: number;
	reminder_max_count: number | null;
};
const flags = async () =>
	api<Flags>('GET', '/settings/feature-flags', undefined, await adminToken());

// The settings are shared by every test running at the same time: only change what nobody else looks at,
// and put it back.
test('admin adds email domains and changes who sees an entry', async ({ page }) => {
	const before = await flags();
	const run = uniqueRun().toLowerCase();
	try {
		await logIn(page, e2eAdmin.email, e2eAdmin.password);
		await page
			.getByRole('navigation', { name: 'Main menu' })
			.getByRole('link', { name: 'Settings' })
			.click();
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('Settings');
		await expect(page.getByLabel('Length of a lesson in minutes')).toHaveValue('45');

		// A range the wrong way round isn't saved.
		await page.getByLabel('From year').selectOption({ label: 'Year 10' });
		await page.getByLabel('To year').selectOption({ label: 'Year 8' });
		await page.getByRole('button', { name: 'Save' }).click();
		await expect(page.getByLabel('To year')).toHaveAccessibleDescription(/lower than the first/);
		await page.getByLabel('From year').selectOption(String(before.min_year));
		await page.getByLabel('To year').selectOption(String(before.max_year));

		// Reminders only run outside the tests, so changing them disturbs nobody.
		await page.getByLabel('Days between reminders').fill('14');
		await page.getByLabel('At most per request').fill('3');

		const domain = page.getByLabel('New domain');
		await domain.fill('mail@school');
		await page.getByRole('button', { name: 'Add', exact: true }).click();
		await expect(domain).toHaveAccessibleDescription(/just a domain/);
		await domain.fill(`@A-${run}.Example`);
		await domain.press('Enter');
		await expect(page.getByRole('button', { name: `Remove a-${run}.example` })).toBeVisible();
		// Typed but not added: saved all the same.
		await domain.fill(`b-${run}.example`);

		const seen = page.getByRole('checkbox', { name: 'Seen by the school: Teachers' }).first();
		await expect(seen).toBeChecked();
		await seen.uncheck();

		// Leaving asks first.
		page.once('dialog', (dialog) => dialog.dismiss());
		await page.getByRole('link', { name: 'Subjects' }).click();
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('Settings');

		await page.getByRole('button', { name: 'Save' }).click();
		await expect(page.getByText('Settings saved.')).toBeVisible();
		let saved = await flags();
		expect(saved.outside_account_email_domains).toEqual([
			...before.outside_account_email_domains,
			`a-${run}.example`,
			`b-${run}.example`
		]);
		expect(saved.event_visibility['request.seen_by_admin'].toSorted()).toEqual(['member', 'user']);
		expect(saved).toMatchObject({ reminder_interval_days: 14, reminder_max_count: 3 });
		expect(saved).toMatchObject({ min_year: before.min_year, max_year: before.max_year });
		// Types not on the page keep what they had.
		expect(saved.event_visibility['request.deleted']).toEqual(
			before.event_visibility['request.deleted']
		);

		await page.reload();
		await expect(seen).not.toBeChecked();
		await seen.check();
		await page.getByRole('button', { name: `Remove a-${run}.example` }).click();
		await page.getByRole('button', { name: `Remove b-${run}.example` }).click();
		// Emptied: no limit any more.
		await expect(page.getByLabel('At most per request')).toHaveValue('3');
		await page.getByLabel('At most per request').fill('');
		await page.getByRole('button', { name: 'Save' }).click();
		await expect(page.getByText('Settings saved.')).toBeVisible();
		saved = await flags();
		expect(saved.outside_account_email_domains).toEqual(before.outside_account_email_domains);
		expect(saved.reminder_max_count).toBeNull();
		expect(saved.event_visibility['request.seen_by_admin'].toSorted()).toEqual([
			'member',
			'teacher',
			'user'
		]);

		await page.setViewportSize({ width: 390, height: 844 });
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
	} finally {
		await api('PATCH', '/settings/feature-flags', before, await adminToken());
	}
});
