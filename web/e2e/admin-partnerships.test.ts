import { expect, test } from '@playwright/test';
import { e2eAdmin } from '../playwright.config';
import { adminToken, api } from './api';
import { logIn, newMember, newParent, subjectId } from './helpers';

/** A partnership made by the school, without request and offer. */
async function partnership(parentToken: string, member_id: string, student: string) {
	const admin = await adminToken();
	const { id: student_id } = await api<{ id: string }>(
		'POST',
		'/students',
		{ name: student, gender: 'female', year: 7 },
		parentToken
	);
	const { id } = await api<{ id: string }>(
		'POST',
		'/partnerships',
		{ student_id, member_id, subjects: [{ subject_id: await subjectId('Maths'), hours: 2 }] },
		admin
	);
	return id;
}

test('admin finds partnerships by status and search', async ({ page }) => {
	const run = Date.now();
	const parent = await newParent(`Sabine ${run}`);
	const tutor = await newMember(`Jonas ${run}`);
	const { id: tutorId } = await api<{ id: string }>('GET', '/accounts/me', undefined, tutor.token);
	await partnership(parent.token, tutorId, `Lina ${run}`);
	const ended = await partnership(parent.token, tutorId, `Paul ${run}`);
	await api('POST', `/partnerships/${ended}/end`, { end_reason: 'Moved away.' }, tutor.token);

	await logIn(page, e2eAdmin.email, e2eAdmin.password);
	await page
		.getByRole('navigation', { name: 'Main menu' })
		.getByRole('link', { name: 'Partnerships' })
		.click();
	// The tutor, the parent and the student find it.
	for (const name of ['Jonas', 'Sabine', 'Lina']) {
		await page.getByRole('searchbox').fill(`${name} ${run}`);
		await expect(page.getByRole('rowheader')).toHaveCount(1);
	}
	const row = page.getByRole('row', { name: `Lina ${run}` });
	await expect(row).toContainText(`Year 7 · Sabine ${run}`);
	await expect(row).toContainText(`Jonas ${run}`);
	await expect(row).toContainText('Maths 2 h');
	await expect(row).toContainText('Added by the school');

	await page.getByRole('searchbox').fill(String(run));
	await page.getByRole('link', { name: 'Ended (1)' }).click();
	await expect(page.getByRole('rowheader')).toContainText(`Paul ${run}`);
	await expect(page.getByRole('columnheader', { name: 'End', exact: true })).toBeVisible();

	// Cards on a phone, without scrolling sideways.
	await page.setViewportSize({ width: 390, height: 844 });
	await expect(page.getByRole('listitem').filter({ hasText: `Paul ${run}` })).toBeVisible();
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});
