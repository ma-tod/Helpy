import { expect, test } from '@playwright/test';
import { e2eAdmin } from '../playwright.config';
import { adminToken, api } from './api';
import { forwardedOffer, logIn, newMember, newParent, publicRequest } from './helpers';

test('admin finds requests by status and search', async ({ page }) => {
	const run = Date.now();
	const parent = await newParent(`Sabine ${run}`);
	const hours = [
		{ label: 'Maths', hours: 2 },
		{ label: 'German', hours: 1 }
	];
	const open = await publicRequest(parent.token, hours, `Emil ${run}`);
	const hidden = await publicRequest(parent.token, hours, `Lina ${run}`);
	const placed = await publicRequest(parent.token, hours, `Paul ${run}`);
	const admin = await adminToken();
	await api('PATCH', `/requests/${hidden}`, { visibility_status: 'hidden' }, admin);
	await api('POST', `/requests/${placed}/close`, { successful: true }, admin);
	const tutor = await newMember('Jonas Weber');
	await forwardedOffer(tutor.token, open, [{ label: 'Maths', hours: 2 }], 10);

	await logIn(page, e2eAdmin.email, e2eAdmin.password);
	const menu = page.getByRole('navigation', { name: 'Main menu' });
	await menu.getByRole('link', { name: /^Requests \(\d+ waiting\)/ }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Requests');

	// Searching by the parent finds all three, the hidden one first.
	await page.getByRole('searchbox').fill(`sabine ${run}`);
	const rows = page.getByRole('row').filter({ hasText: String(run) });
	await expect(rows).toHaveCount(3);
	await expect(rows.nth(0)).toContainText(`Lina ${run}`);
	await expect(rows.nth(0)).toContainText('Hidden');
	await expect(rows.nth(1)).toContainText(`Emil ${run}`);
	await expect(rows.nth(1)).toContainText('Maths 2 h');
	await expect(rows.nth(1).getByRole('cell').nth(2)).toHaveText('1');
	await expect(rows.nth(2)).toContainText('Successfully placed');

	const tabs = page.getByRole('navigation', { name: 'Filter requests' });
	await tabs.getByRole('link', { name: 'Closed (1)' }).click();
	await expect(rows).toHaveCount(1);
	await expect(page).toHaveURL(/status=closed&q=sabine/);
	await page.getByRole('searchbox').fill(`Emil ${run}`);
	await expect(page.getByText('No requests here.')).toBeVisible();
	await tabs.getByRole('link', { name: 'All (1)' }).click();
	await expect(rows).toHaveCount(1);

	// Once the parent's account is deleted, the request stays.
	const { id } = await api<{ id: string }>('GET', '/accounts/me', undefined, parent.token);
	await api('DELETE', `/accounts/${id}`, undefined, admin);
	await page.reload();
	await expect(rows).toContainText('Deleted account');
});
