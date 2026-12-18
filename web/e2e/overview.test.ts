import { expect, test } from '@playwright/test';
import { api } from './api';
import { forwardedOffer, logIn, newMember, newParent, publicRequest } from './helpers';

test('overview puts offers first and links to everything else', async ({ page }) => {
	const parent = await newParent();
	const requestId = await publicRequest(parent.token, [
		{ label: 'Maths', hours: 2 },
		{ label: 'German', hours: 1 }
	]);
	const jonas = await newMember('Jonas Weber');
	const aylin = await newMember('Aylin Demir');
	await forwardedOffer(jonas.token, requestId, [{ label: 'Maths', hours: 2 }], 10);
	const accepted = await forwardedOffer(aylin.token, requestId, [{ label: 'German', hours: 1 }], 9);
	await api('POST', `/offers/${accepted}/accept`, undefined, parent.token);
	await logIn(page, parent.email);

	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Hi, Sabine');
	const offers = page.getByRole('region', { name: '1 offer is waiting for you' });
	await expect(offers).toContainText('Jonas Weber');
	await expect(offers).toContainText('Maths for Emil · 2 h per week · €10 per hour');

	await expect(page.getByRole('link', { name: /Emil Krüger Maths 2 h/ })).toBeVisible();
	await expect(page.getByRole('link', { name: /Emil Krüger Year 7/ })).toBeVisible();
	await page.getByRole('link', { name: /Emil learns with Aylin Demir/ }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Emil and Aylin');

	await page.goto('/');
	await page.getByRole('link', { name: 'View: Jonas Weber' }).click();
	await expect(page).toHaveURL('/offers');
});

test('new parent: empty sections and a way to start', async ({ page }) => {
	const { email } = await newParent();
	await logIn(page, email);
	await expect(page.getByText('No open requests right now.')).toBeVisible();
	await expect(page.getByText('No students yet.')).toBeVisible();
	await expect(page.getByText('No active partnerships yet.')).toBeVisible();
	await expect(page.getByRole('region', { name: /offer/ })).toHaveCount(0);
	await page.getByRole('link', { name: 'Ask for tutoring' }).click();
	await expect(page).toHaveURL('/requests/new');
});
