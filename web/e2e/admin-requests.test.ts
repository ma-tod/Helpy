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

test('admin publishes, hides and closes a request', async ({ page }) => {
	const run = Date.now();
	const parent = await newParent(`Sabine ${run}`);
	const maths = [{ label: 'Maths', hours: 2 }];
	const id = await publicRequest(parent.token, maths, `Emil ${run}`, 'Fractions, please.');
	const admin = await adminToken();
	await api('PATCH', `/requests/${id}`, { visibility_status: 'hidden' }, admin);
	const tutor = await newMember('Jonas Weber');
	const seenByTutor = async () => {
		const { requests } = await api<{ requests: { id: string }[] }>(
			'GET',
			'/requests',
			undefined,
			tutor.token
		);
		return requests.some((r) => r.id === id);
	};

	await logIn(page, e2eAdmin.email, e2eAdmin.password);
	await page.goto(`/admin/requests?q=${run}`);
	await page.getByRole('link', { name: `Check: Emil ${run}` }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Request for Emil');
	await expect(page.getByText('Fractions, please.')).toBeVisible();
	await expect(page.getByRole('link', { name: `Sabine ${run}` })).toBeVisible();
	expect(await seenByTutor()).toBe(false);

	const hidden = page.getByRole('heading', { name: 'Still hidden' });
	await page.getByRole('button', { name: 'Publish' }).click();
	await expect(page.getByText('Published. Tutors can make offers now.')).toBeVisible();
	await expect(hidden).toBeHidden();
	expect(await seenByTutor()).toBe(true);
	await page.getByRole('button', { name: 'Hide' }).click();
	await expect(hidden).toBeVisible();
	await page.getByRole('button', { name: 'Publish' }).click();
	await expect(hidden).toBeHidden();
	// The history says who did it.
	await expect(page.getByText(`· Sabine ${run}`)).toBeVisible();

	// Closing needs an answer and declines the running offer.
	const offer = await forwardedOffer(tutor.token, id, maths, 10);
	await page.reload();
	await page.getByRole('button', { name: 'Close' }).click();
	const dialog = page.getByRole('alertdialog');
	await expect(dialog.getByText('1 running offer is declined')).toBeVisible();
	await expect(dialog.getByRole('button', { name: 'Close request' })).toBeDisabled();
	await dialog.getByRole('radio', { name: /^Yes, placed/ }).check();
	await dialog.getByRole('button', { name: 'Close request' }).click();
	await expect(page.getByText('Request closed.')).toBeVisible();
	await expect(dialog).toBeHidden();
	await expect(page.getByText('Successfully placed')).toBeVisible();
	await expect(page.getByText('Closed, tutoring found')).toBeVisible();
	await expect(page.getByRole('button', { name: /^(Hide|Publish|Close)$/ })).toHaveCount(0);
	const { status } = await api<{ status: string }>('GET', `/offers/${offer}`, undefined, admin);
	expect(status).toBe('declined');

	// The tutor reads why.
	await page.context().clearCookies();
	await logIn(page, tutor.email);
	await page.goto(`/my-offers/${offer}`);
	await expect(page.getByText(/The school closed this request/)).toBeVisible();
});

test('a request closed meanwhile shows its new state; admins delete requests', async ({ page }) => {
	const parent = await newParent();
	const id = await publicRequest(parent.token, [{ label: 'Maths', hours: 1 }]);
	await logIn(page, e2eAdmin.email, e2eAdmin.password);
	await page.goto(`/admin/requests/${id}`);
	await expect(page.getByRole('button', { name: 'Hide' })).toBeVisible();
	await api('POST', `/requests/${id}/close`, { successful: false }, await adminToken());
	await page.getByRole('button', { name: 'Hide' }).click();
	await expect(page.getByText('The request was changed in the meantime.')).toBeVisible();
	await expect(page.getByText('Request closed')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Hide' })).toHaveCount(0);

	await page.getByRole('button', { name: 'Delete' }).click();
	await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
	await expect(page).toHaveURL('/admin/requests');
	expect((await page.goto(`/admin/requests/${id}`))!.status()).toBe(404);
});
