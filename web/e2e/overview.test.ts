import { expect, test } from '@playwright/test';
import { adminToken, api } from './api';
import { forwardedOffer, logIn, newMember, newParent, publicRequest, subjectId } from './helpers';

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

test('tutor sees requests in their subjects and how many others are open', async ({ page }) => {
	const admin = await adminToken();
	const parent = await newParent();
	// A subject of its own, so other tests' requests don't count as matching.
	const label = `Overview ${Date.now()}`;
	const { id: subject } = await api<{ id: string }>('POST', '/subjects', { label }, admin);
	const offered = await publicRequest(parent.token, [{ label, hours: 1 }]);
	await publicRequest(parent.token, [{ label, hours: 2 }], 'Emil Krüger', 'Fractions, please.');
	await publicRequest(parent.token, [{ label: 'German', hours: 1 }]);
	const jonas = await newMember('Jonas Weber');
	await api('PATCH', '/accounts/me', { subjects: [subject] }, jonas.token);
	// Turned off again to keep it out of the other tests' forms.
	await api('PATCH', `/subjects/${subject}`, { active: false }, admin);
	await forwardedOffer(jonas.token, offered, [{ label, hours: 1 }], 10);
	await api(
		'POST',
		'/partnership-drafts',
		{
			student_name: 'Nele Brandt',
			student_year: 6,
			student_gender: 'female',
			subjects: [{ subject_id: await subjectId('Maths'), hours: 1 }]
		},
		jonas.token
	);
	await logIn(page, jonas.email);

	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Hi, Jonas');
	// The one with the running offer no longer counts.
	const requests = page.getByRole('region', { name: '1 open request in your subjects' });
	await expect(requests).toContainText(/\d+ more (is|are) open in other subjects\./);
	await expect(requests).toContainText('Fractions, please.');
	await expect(page.getByRole('link', { name: `${label} 1 h €10 per hour` })).toContainText(
		'Forwarded'
	);
	await expect(page.getByText('No active partnerships yet.')).toBeVisible();
	await expect(page.getByRole('link', { name: /Nele Brandt Year 6 · Maths 1 h/ })).toBeVisible();

	await requests.getByRole('link', { name: `Make an offer: ${label}` }).click();
	await expect(page).toHaveURL(/\/find-requests\/.+\/offer$/);
});

test('new tutor without subjects is led to the profile', async ({ page }) => {
	const parent = await newParent();
	await publicRequest(parent.token, [{ label: 'German', hours: 1 }]);
	const { email } = await newMember('Mira Yilmaz');
	await logIn(page, email);
	const requests = page.getByRole('region', { name: '0 open requests in your subjects' });
	await expect(requests).toContainText('open in other subjects.');
	await expect(page.getByText('No running offers right now.')).toBeVisible();
	await expect(page.getByText('Reports your school is checking')).toHaveCount(0);
	await requests.getByRole('link', { name: 'Add them in your profile' }).click();
	await expect(page).toHaveURL('/profile');
});
