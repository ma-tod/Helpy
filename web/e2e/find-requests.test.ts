import { api } from './api';
import { logIn, newMember, newParent, publicRequest } from './helpers';
import { expect, test } from './test';

test('tutor finds a request and makes an offer', async ({ page }) => {
	const parent = await newParent();
	// The test database keeps other tests' requests: this one is told apart by its text.
	const info = `Fractions before the test ${Date.now()}`;
	await publicRequest(
		parent.token,
		[
			{ label: 'Maths', hours: 2 },
			{ label: 'German', hours: 1 }
		],
		'Emil Krüger',
		info
	);
	const mathsInfo = `Only maths ${Date.now()}`;
	await publicRequest(parent.token, [{ label: 'Maths', hours: 1 }], 'Lina Krüger', mathsInfo);
	const member = await newMember('Jonas Weber');
	await logIn(page, member.email);

	await page.getByRole('link', { name: 'Find requests' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Find requests');
	const card = page.locator('[data-slot=card]', { hasText: info });
	const mathsOnly = page.locator('[data-slot=card]', { hasText: mathsInfo });
	await expect(card).toContainText('2 h open');
	// Year and gender, but no name: anonymize_student_names is on by default.
	await expect(card).toContainText('For a boy in year 7');
	await expect(card).not.toContainText('Emil');

	// Several subjects at once: requests that need at least one of them.
	const filter = page.getByRole('navigation', { name: 'Filter by subject' });
	await filter.getByText('German').click();
	await expect(filter.getByText('German')).toHaveAttribute('aria-current', 'true');
	await expect(card).toBeVisible();
	await expect(mathsOnly).toHaveCount(0);
	await filter.getByText('Maths').click();
	await expect(filter.getByText('German')).toHaveAttribute('aria-current', 'true');
	await expect(mathsOnly).toBeVisible();
	await filter.getByText('All').click();
	await expect(filter.getByText('German')).not.toHaveAttribute('aria-current');
	await expect(mathsOnly).toBeVisible();
	await card.getByRole('link', { name: /Make an offer/ }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Make an offer');

	// Nothing ticked yet.
	await page.getByRole('button', { name: 'Send offer' }).click();
	await expect(page.getByText('Please fill this in.')).toBeVisible();

	await page.getByLabel(/Maths/).check();
	await expect(page.getByRole('group', { name: 'Hours per week for Maths' })).toContainText('2 h');
	await page.getByRole('button', { name: 'One hour less' }).click();
	await expect(page.getByRole('group', { name: 'Hours per week for Maths' })).toContainText('1 h');
	await page.getByLabel('Price per hour (optional)').fill('9,50');
	await page.getByLabel('Message (optional)').fill('I have time on Mondays.');
	await page.getByRole('button', { name: 'Send offer' }).click();

	await expect(page.getByText('Offer sent. Your school checks it now.')).toBeVisible();
	await expect(page).toHaveURL('/my-offers');
	await page.getByRole('link', { name: 'Find requests' }).click();
	await expect(card).toContainText('You made an offer');
	await expect(card.getByRole('link', { name: /Make an offer/ })).toHaveCount(0);
	await expect(card.getByRole('link', { name: /View your offer/ })).toBeVisible();

	const { offers } = await api<{
		offers: { subjects: { hours: number }[]; price: number; additional_info: string }[];
	}>('GET', '/offers', undefined, member.token);
	expect(offers).toHaveLength(1);
	expect(offers[0]).toMatchObject({
		subjects: [{ hours: 1 }],
		price: 9.5,
		additional_info: 'I have time on Mondays.'
	});
});

test('only tutors find requests', async ({ page }) => {
	const parent = await newParent();
	await logIn(page, parent.email);
	await page.goto('/find-requests');
	await expect(page).toHaveURL('/');
});
