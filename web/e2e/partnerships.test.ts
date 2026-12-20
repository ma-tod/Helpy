import { expect, test } from '@playwright/test';
import { api } from './api';
import { forwardedOffer, logIn, newMember, newParent, publicRequest } from './helpers';

test('parent ends a partnership with a reason', async ({ page }) => {
	const parent = await newParent();
	const requestId = await publicRequest(parent.token, [{ label: 'Maths', hours: 1 }]);
	const jonas = await newMember('Jonas Weber');
	const offerId = await forwardedOffer(jonas.token, requestId, [{ label: 'Maths', hours: 1 }], 9);
	await api('POST', `/offers/${offerId}/accept`, undefined, parent.token);
	await logIn(page, parent.email);

	// The placed request leads to the partnership too.
	await page.goto('/requests');
	await page.getByRole('link', { name: 'To the partnership' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Emil and Jonas');

	await page.goto('/partnerships');
	await expect(page.getByRole('link', { name: 'Active' })).toHaveAttribute('aria-current', 'page');
	await page.getByRole('link', { name: 'Emil and Jonas' }).click();

	// A reason is required.
	const dialog = page.getByRole('alertdialog');
	await page.getByRole('button', { name: 'End partnership' }).click();
	await dialog.getByRole('button', { name: 'End partnership' }).click();
	await expect(dialog.getByLabel('Reason')).toHaveAccessibleDescription(/Please fill this in\./);
	await dialog.getByLabel('Reason').fill('The exams are over.');
	await dialog.getByRole('button', { name: 'End partnership' }).click();

	await expect(page.getByText('Partnership ended.')).toBeVisible();
	await expect(dialog).toBeHidden();
	await expect(page.getByRole('button', { name: 'End partnership' })).toBeHidden();
	await expect(page.getByText('The exams are over.').first()).toBeVisible();

	await page.goto('/partnerships');
	await expect(page.getByText('No partnerships yet')).toBeVisible();
	await page.getByRole('link', { name: 'Ended' }).click();
	await expect(page.getByRole('link', { name: 'Emil and Jonas' })).toBeVisible();
});

test('tutor sees the student and family of a partnership', async ({ page }) => {
	const parent = await newParent();
	const requestId = await publicRequest(parent.token, [{ label: 'Maths', hours: 1 }]);
	const jonas = await newMember('Jonas Weber');
	const offerId = await forwardedOffer(jonas.token, requestId, [{ label: 'Maths', hours: 1 }], 9);
	await api('POST', `/offers/${offerId}/accept`, undefined, parent.token);
	await logIn(page, jonas.email);

	await page.getByRole('link', { name: 'Partnerships', exact: true }).click();
	const card = page.locator('[data-slot=card]', { hasText: 'Emil and Jonas' });
	await expect(card).toContainText('Emil Krüger · Year 7');
	await card.getByRole('link', { name: 'Emil and Jonas' }).click();

	const contact = page.locator('[data-slot=card]', { hasText: 'Contact' });
	await expect(contact).toContainText('Student · Year 7');
	await expect(contact).toContainText('Family contact');
	await expect(contact).toContainText('Sabine Krüger');
	// The school shares no emails by default.
	await expect(contact.getByRole('link')).toHaveCount(0);
	await expect(contact).toContainText('Ask your school how to get in touch.');

	await page.getByRole('link', { name: 'an offer' }).click();
	await expect(page).toHaveURL(`/my-offers/${offerId}`);
});
