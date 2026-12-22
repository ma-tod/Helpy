import { adminToken, api } from './api';
import { logIn, newMember, newParent, publicRequest, subjectId } from './helpers';
import { expect, test } from './test';

async function offer(
	memberToken: string,
	requestId: string,
	hours: number,
	additional_info = '',
	price?: number
) {
	return api<{ id: string }>(
		'POST',
		'/offers',
		{
			request_id: requestId,
			subjects: [{ subject_id: await subjectId('Maths'), hours }],
			additional_info,
			price
		},
		memberToken
	);
}

test('tutor edits, withdraws and resubmits an offer', async ({ page }) => {
	const parent = await newParent();
	const requestId = await publicRequest(parent.token, [{ label: 'Maths', hours: 2 }]);
	const member = await newMember('Jonas Weber');
	await offer(member.token, requestId, 2, 'Mondays work for me.', 12);
	await logIn(page, member.email);

	await page.getByRole('link', { name: 'My offers' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('My offers');
	const tabs = page.getByRole('navigation', { name: 'Filter offers' });
	await expect(tabs).toContainText('Running (1)');
	const card = page.locator('[data-slot=card]', { hasText: 'Maths' });
	await expect(card).toContainText('Waiting for the school');

	await card.getByRole('link', { name: /View/ }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Offer: Maths');
	await expect(page.getByText('Mondays work for me.')).toBeVisible();
	await expect(page.getByText('Offer sent')).toBeVisible();
	await expect(page.getByText('€12 per hour')).toBeVisible();

	await page.getByRole('link', { name: 'Edit' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Change offer');
	await expect(page.getByRole('group', { name: 'Hours per week for Maths' })).toContainText('2 h');
	await page.getByRole('button', { name: 'One hour less' }).click();
	await page.getByLabel('Message (optional)').fill('Tuesdays too.');
	// Emptied: no price any more.
	await page.getByLabel('Price per hour (optional)').fill('');
	await page.getByRole('button', { name: 'Save changes' }).click();

	await expect(page.getByText('Offer saved.')).toBeVisible();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Offer: Maths');
	const history = page.locator('[data-slot=card]', { hasText: 'History' });
	await expect(history).toContainText('Offer changed');
	await expect(history).toContainText('Maths: 2 h');
	await expect(page.getByText('No price given')).toBeVisible();

	await page.getByRole('button', { name: 'Withdraw' }).click();
	await expect(page.getByRole('alertdialog')).toContainText('Withdraw this offer?');
	await page.getByRole('alertdialog').getByRole('button', { name: 'Withdraw' }).click();
	await expect(page.getByText('Offer withdrawn.')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Send again' })).toBeVisible();
	await page.getByRole('button', { name: 'Send again' }).click();
	await expect(page.getByText('Offer sent again.')).toBeVisible();
	await expect(page.getByRole('link', { name: 'Edit' })).toBeVisible();
});

test('tutor sees that someone else took some of the hours', async ({ page }) => {
	const parent = await newParent();
	const requestId = await publicRequest(parent.token, [{ label: 'Maths', hours: 3 }]);
	const member = await newMember('Jonas Weber');
	const mine = await offer(member.token, requestId, 3);
	const other = await newMember('Mira Schulz');
	const theirs = await offer(other.token, requestId, 1);
	await api('POST', `/offers/${theirs.id}/accept`, undefined, await adminToken());
	await logIn(page, member.email);

	await page.goto(`/my-offers/${mine.id}`);
	await expect(page.getByText('Your offer got smaller')).toBeVisible();
	await expect(page.getByText('instead of 3 h')).toBeVisible();
	await expect(
		page.locator('[data-slot=card]', { hasText: 'History' }).getByText('Made smaller automatically')
	).toBeVisible();
});
