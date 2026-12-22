import { e2eAdmin } from '../playwright.config';
import { adminToken, api, uniqueRun } from './api';
import { logIn, newMember, newParent, publicRequest, subjectId } from './helpers';
import { expect, test } from './test';

const maths = (hours: number) => [{ label: 'Maths', hours }];

async function offer(token: string, request_id: string, hours: number, additional_info = '') {
	const { id } = await api<{ id: string }>(
		'POST',
		'/offers',
		{
			request_id,
			subjects: [{ subject_id: await subjectId('Maths'), hours }],
			price: 10,
			additional_info
		},
		token
	);
	return id;
}

test('admin forwards an offer, the parent gets it', async ({ page }) => {
	const run = uniqueRun();
	const parent = await newParent(`Sabine ${run}`);
	const request = await publicRequest(parent.token, maths(2), `Emil ${run}`);
	const jonas = await newMember(`Jonas ${run}`);
	const id = await offer(jonas.token, request, 2, 'Tuesdays suit me.');

	await logIn(page, e2eAdmin.email, e2eAdmin.password);
	const menu = page.getByRole('navigation', { name: 'Main menu' });
	await menu.getByRole('link', { name: /^Offers \(\d+ waiting\)/ }).click();
	await page.getByRole('searchbox').fill(String(run));
	await expect(page.getByRole('heading', { name: `For Emil ${run}` })).toBeVisible();
	await expect(page.getByText('Tuesdays suit me.')).toBeVisible();

	// Forwarding asks first, with a text for the tutor that goes out once the parents accept.
	const dialog = page.getByRole('alertdialog');
	await page.getByRole('button', { name: `Forward the offer from Jonas ${run}` }).click();
	await expect(dialog).toContainText(`Sabine ${run} sees the offer and decides.`);
	await dialog.getByLabel('Message to the tutor (optional)').fill('Please call the family first.');
	await dialog.getByRole('button', { name: 'Forward' }).click();
	await expect(page.getByText(`Forwarded to Sabine ${run}.`)).toBeVisible();
	await expect(page.getByText('No offers here.')).toBeVisible();
	await page.getByRole('link', { name: 'Forwarded (1)' }).click();
	await expect(page.getByText(`Waiting for Sabine ${run}`)).toBeVisible();

	// Accepting it now starts with that text; the tutor sees it in the offer's history.
	await page.getByRole('button', { name: `Accept the offer from Jonas ${run}` }).click();
	await expect(dialog.getByLabel('Message to the tutor (optional)')).toHaveValue(
		'Please call the family first.'
	);
	await dialog.getByRole('button', { name: 'Cancel' }).click();
	const { events } = await api<{ events: { type: string; data: Record<string, unknown> }[] }>(
		'GET',
		`/offers/${id}/events`,
		undefined,
		jonas.token
	);
	expect(events.find((e) => e.type === 'offer.forwarded')?.data.member_message).toBe(
		'Please call the family first.'
	);
	const { offers } = await api<{ offers: { id: string }[] }>(
		'GET',
		'/offers',
		undefined,
		parent.token
	);
	expect(offers.map((o) => o.id)).toEqual([id]);

	// Declining asks first.
	await page.getByRole('button', { name: `Decline the offer from Jonas ${run}` }).click();
	await dialog.getByRole('button', { name: 'Cancel' }).click();
	await expect(dialog).toBeHidden();
	await page.getByRole('button', { name: `Decline the offer from Jonas ${run}` }).click();
	await dialog.getByRole('button', { name: 'Decline' }).click();
	await expect(page.getByText('Offer declined.')).toBeVisible();
	await page.getByRole('link', { name: 'Decided (1)' }).click();
	await expect(page.getByRole('article')).toContainText('Declined');
	await expect(page.getByRole('article').getByRole('button')).toHaveCount(0);
});

test('accepting shows what it does, on the page of the request', async ({ page }) => {
	const run = uniqueRun();
	const parent = await newParent(`Sabine ${run}`);
	const request = await publicRequest(
		parent.token,
		[...maths(2), { label: 'German', hours: 1 }],
		`Emil ${run}`
	);
	const jonas = await newMember(`Jonas ${run}`);
	const tom = await newMember(`Tom ${run}`);
	const mira = await newMember(`Mira ${run}`);
	await offer(jonas.token, request, 1);
	await offer(tom.token, request, 2);
	await offer(mira.token, request, 1);

	await logIn(page, e2eAdmin.email, e2eAdmin.password);
	await page.goto(`/admin/requests/${request}`);
	await expect(page.getByRole('article')).toHaveCount(3);
	await page.getByRole('button', { name: `Accept the offer from Jonas ${run}` }).click();
	const dialog = page.getByRole('alertdialog');
	await expect(dialog.getByText(`You decide for Sabine ${run}.`)).toBeVisible();
	await expect(dialog.getByText('Maths: 2 h become 1 h')).toBeVisible();
	await expect(dialog.getByText('German stays at 1 h')).toBeVisible();
	await expect(dialog.getByText('1 other offer gets smaller')).toBeVisible();
	await expect(dialog.getByText(`Tom ${run}: now Maths 1 h`)).toBeVisible();
	await expect(dialog.getByText(/declined/)).toHaveCount(0);
	await dialog.getByRole('button', { name: 'Accept' }).click();
	await expect(page.getByText(`Accepted. The partnership with Jonas ${run} starts.`)).toBeVisible();
	await expect(dialog).toBeHidden();
	await expect(page.getByText('Some hours were placed')).toBeVisible();

	// What the dialog said is what happened; the next one takes the last hour of Maths.
	const tomsOffer = page.getByRole('article').filter({ hasText: `Tom ${run}` });
	await expect(tomsOffer).toContainText('Maths 1 h');
	await page.getByRole('button', { name: `Accept the offer from Tom ${run}` }).click();
	await expect(dialog.getByText('1 other offer is declined')).toBeVisible();
	await expect(dialog.getByText(`Mira ${run}, Maths 1 h`)).toBeVisible();
	await dialog.getByRole('button', { name: 'Accept' }).click();
	await expect(page.getByRole('article').filter({ hasText: `Mira ${run}` })).toContainText(
		'Declined'
	);
	const { partnerships } = await api<{ partnerships: unknown[] }>(
		'GET',
		'/partnerships',
		undefined,
		parent.token
	);
	expect(partnerships).toHaveLength(2);
});

test('offers that cannot be forwarded or no longer fit say so', async ({ page }) => {
	const run = uniqueRun();
	const admin = await adminToken();
	const tutor = await newMember(`Jonas ${run}`);
	// The parent asks for less now than was offered.
	const parent = await newParent();
	const changed = await publicRequest(parent.token, maths(2), `Emil ${run}`);
	await offer(tutor.token, changed, 2);
	await api(
		'PATCH',
		`/requests/${changed}`,
		{ subjects: [{ subject_id: await subjectId('Maths'), hours: 1 }] },
		parent.token
	);
	// This parent's account is gone.
	const gone = await newParent();
	const orphan = await publicRequest(gone.token, maths(2), `Lina ${run}`);
	await offer(tutor.token, orphan, 2);
	const { id } = await api<{ id: string }>('GET', '/accounts/me', undefined, gone.token);
	await api('DELETE', `/accounts/${id}`, undefined, admin);

	await logIn(page, e2eAdmin.email, e2eAdmin.password);
	await page.goto(`/admin/offers?q=${run}`);
	const cards = page.getByRole('article');
	await expect(cards).toHaveCount(2);
	await expect(cards.nth(0)).toContainText('no longer fits the request');
	await expect(cards.nth(0).getByRole('button')).toHaveText(['Decline']);
	await expect(cards.nth(1)).toContainText('account is deleted');
	await expect(cards.nth(1).getByRole('button')).toHaveText(['Accept', 'Decline']);

	await page.getByRole('button', { name: `Accept the offer from Jonas ${run}` }).click();
	const dialog = page.getByRole('alertdialog');
	await expect(dialog.getByText('The request is closed')).toBeVisible();
	// Someone else decides first.
	await api('POST', `/requests/${orphan}/close`, { successful: false }, admin);
	await dialog.getByRole('button', { name: 'Accept' }).click();
	await expect(page.getByText(/changed in the meantime/)).toBeVisible();
	await expect(cards).toHaveCount(1);
});
