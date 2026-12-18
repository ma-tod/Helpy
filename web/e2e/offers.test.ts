import { expect, test } from '@playwright/test';
import { forwardedOffer, logIn, newMember, newParent, publicRequest } from './helpers';

test('parent accepts one offer and declines another', async ({ page }) => {
	const parent = await newParent();
	const requestId = await publicRequest(parent.token, [
		{ label: 'Maths', hours: 2 },
		{ label: 'German', hours: 1 }
	]);
	const jonas = await newMember('Jonas Weber', 'Year 11, I like maths and explain calmly.');
	const mira = await newMember('Mira Yılmaz');
	await forwardedOffer(
		jonas.token,
		requestId,
		[{ label: 'Maths', hours: 2 }],
		10,
		'Tuesdays work.'
	);
	await forwardedOffer(mira.token, requestId, [{ label: 'German', hours: 1 }], 12.5);
	await logIn(page, parent.email);

	// The menu and the request point to the offers.
	await expect(page.getByRole('link', { name: /Offers for me/ })).toContainText('2');
	await page.goto(`/requests/${requestId}`);
	await expect(page.getByText('2 offers are waiting for you')).toBeVisible();
	await expect(page.getByText('From Jonas Weber and Mira Yılmaz.')).toBeVisible();
	await page.getByRole('link', { name: 'View offers' }).click();

	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Offers for me');
	const jonasCard = page.getByRole('heading', { name: 'Jonas Weber' }).locator('../../..');
	await expect(jonasCard).toContainText('Year 11, I like maths and explain calmly.');
	await expect(jonasCard).toContainText('Maths 2 h per week');
	await expect(jonasCard).toContainText('Emil');
	await expect(jonasCard).toContainText('€10 per hour');
	await expect(jonasCard).toContainText('Tuesdays work.');

	// Declining asks first; "Back" changes nothing.
	const dialog = page.getByRole('alertdialog');
	await page.getByRole('button', { name: 'Decline the offer from Mira Yılmaz' }).click();
	await dialog.getByRole('button', { name: 'Back' }).click();
	await expect(dialog).toBeHidden();
	await page.getByRole('button', { name: 'Decline the offer from Mira Yılmaz' }).click();
	await dialog.getByRole('button', { name: 'Yes, decline' }).click();
	await expect(page.getByText('Offer declined.')).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Mira Yılmaz' })).toBeHidden();

	await page.getByRole('button', { name: 'Accept the offer from Jonas Weber' }).click();
	await expect(dialog).toContainText('Jonas Weber helps Emil for €10 per hour.');
	await dialog.getByRole('button', { name: 'Yes, accept' }).click();
	await expect(page.getByText('Partnership with Jonas Weber started.')).toBeVisible();

	// Straight to the new partnership, with the tutor's email to get in touch.
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Emil and Jonas');
	await expect(page.getByText('€10 per hour')).toBeVisible();
	await expect(page.getByRole('link', { name: /^member-.*@outside\.example\.com$/ })).toBeVisible();
	await expect(page.getByText('Partnership started')).toBeVisible();
	await expect(page.getByRole('link', { name: /Offers for me/ })).not.toContainText('2');

	// Only German is still open.
	await page.goto(`/requests/${requestId}`);
	await expect(page.getByText('German 1 h per week')).toBeVisible();
	await expect(page.getByText('Maths 2 h per week')).toBeHidden();
	await expect(page.getByText('Some hours were placed')).toBeVisible();
	await page.goto('/offers');
	await expect(page.getByText('No offers for you right now')).toBeVisible();
});
