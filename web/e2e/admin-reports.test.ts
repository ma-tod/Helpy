import { e2eAdmin } from '../playwright.config';
import { adminToken, api, uniqueRun } from './api';
import { logIn, newMember, newParent, subjectId } from './helpers';
import { expect, test } from './test';

/** A report as the tutor would have sent it. */
async function report(token: string, student_name: string) {
	const { id } = await api<{ id: string }>(
		'POST',
		'/partnership-drafts',
		{
			student_name,
			student_year: 6,
			student_gender: 'male',
			subjects: [{ subject_id: await subjectId('Maths'), hours: 2 }],
			info: 'Since October, on Wednesdays.'
		},
		token
	);
	return id;
}

const partnershipsOf = async (token: string) =>
	(await api<{ partnerships: unknown[] }>('GET', '/partnerships', undefined, token)).partnerships;

test('admin accepts a report for a student who is already there', async ({ page }) => {
	const run = uniqueRun();
	const parent = await newParent(`Sabine ${run}`);
	await api('POST', '/students', { name: `Ole ${run}`, gender: 'male', year: 6 }, parent.token);
	await api('POST', '/students', { name: `Emil ${run}`, gender: 'male', year: 8 }, parent.token);
	const tutor = await newMember(`Jonas ${run}`);
	const ole = await report(tutor.token, `Ole ${run}`);
	await report(tutor.token, `Emi ${run}`);

	await logIn(page, e2eAdmin.email, e2eAdmin.password);
	const menu = page
		.getByRole('navigation', { name: 'Main menu' })
		.getByRole('link', { name: 'Reports' });
	await expect(menu).toContainText(/\d/);
	await menu.click();
	await page.getByRole('searchbox').fill(`jonas ${run}`);
	await expect(page.getByRole('article')).toHaveCount(2);
	const card = page.getByRole('article').filter({ hasText: `Ole ${run}` });
	await expect(card).toContainText('Year 6, male');
	await expect(card).toContainText(`Reported by Jonas ${run}`);
	await expect(card).toContainText('Maths 2 h per week');
	await expect(card).toContainText('Since October, on Wednesdays.');

	// The student with the same name is suggested, but nothing is chosen.
	await card.getByRole('button', { name: /^Accept/ }).click();
	const dialog = page.getByRole('dialog', { name: 'Accept report' });
	await expect(dialog.getByRole('radio')).toHaveCount(3);
	await expect(dialog.getByRole('radio', { checked: true })).toHaveCount(0);
	await dialog.getByRole('button', { name: 'Accept' }).click();
	await expect(dialog.getByRole('alert')).toHaveText('Please choose which student it is.');
	await dialog.getByRole('radio', { name: `Yes, Ole ${run}` }).check();
	await expect(dialog.getByRole('alert')).toHaveCount(0);
	await dialog.getByLabel('Message to the tutor (optional)').fill('Thanks for reporting!');
	await dialog.getByRole('button', { name: 'Accept' }).click();
	await expect(page.getByText(`The partnership with Jonas ${run} has started.`)).toBeVisible();
	// The text went to the tutor with the mail and stays in the report's history.
	const { events } = await api<{ events: { type: string; data: Record<string, unknown> }[] }>(
		'GET',
		`/partnership-drafts/${ole}/events`,
		undefined,
		tutor.token
	);
	expect(events.find((e) => e.type === 'draft.accepted')?.data.member_message).toBe(
		'Thanks for reporting!'
	);
	await expect(dialog).toBeHidden();
	// The parents see it right away.
	expect(await partnershipsOf(parent.token)).toHaveLength(1);

	// Written differently: pick the student from the list.
	await page.getByRole('button', { name: `Accept the report about Emi ${run}` }).click();
	await dialog.getByRole('radio', { name: 'Yes, choose from the list' }).check();
	await dialog.getByRole('button', { name: 'Accept' }).click();
	const picker = dialog.getByRole('button', { name: /^Student:/ });
	await expect(picker).toHaveAttribute('aria-invalid', 'true');
	await picker.click();
	const list = page.getByRole('dialog', { name: 'Choose a student' });
	await list.getByRole('searchbox').fill(`Emil ${run}`);
	await list.getByRole('button', { name: `Emil ${run}` }).click();
	await expect(list).toBeHidden();
	await expect(picker).toContainText(`Year 8 · Sabine ${run}`);
	await dialog.getByRole('button', { name: 'Accept' }).click();
	await expect(page.getByText('No reports here.')).toBeVisible();
	expect(await partnershipsOf(parent.token)).toHaveLength(2);

	await page.getByRole('link', { name: 'Done (2)' }).click();
	await page
		.getByRole('article')
		.filter({ hasText: `Emi ${run}` })
		.getByRole('link', { name: 'To the partnership' })
		.click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Emil and Jonas');
});

test('admin adds the reported student or declines', async ({ page }) => {
	const run = uniqueRun();
	const tutor = await newMember(`Mira ${run}`);
	await report(tutor.token, `Paul ${run}`);
	await report(tutor.token, `Tom ${run}`);
	const withdrawn = await report(tutor.token, `Ben ${run}`);

	await logIn(page, e2eAdmin.email, e2eAdmin.password);
	await page.goto(`/admin/reports?q=${run}`);
	await page.getByRole('button', { name: `Accept the report about Paul ${run}` }).click();
	const dialog = page.getByRole('dialog');
	// Nobody has that name.
	await expect(dialog.getByRole('radio')).toHaveCount(2);
	await dialog.getByRole('radio', { name: 'No, add the student' }).check();
	await dialog.getByRole('button', { name: 'Accept' }).click();
	await expect(page.getByText(`The partnership with Mira ${run} has started.`)).toBeVisible();
	const { students } = await api<{ students: { name: string; year: number }[] }>(
		'GET',
		'/students',
		undefined,
		await adminToken()
	);
	expect(students.find((s) => s.name === `Paul ${run}`)?.year).toBe(6);

	await page.getByRole('button', { name: `Decline the report about Tom ${run}` }).click();
	await page.getByRole('alertdialog').getByRole('button', { name: 'Decline' }).click();
	await expect(page.getByText('Report declined.', { exact: true })).toBeVisible();

	// The tutor withdraws it while the page is open (and has finished reloading after the decline).
	await expect(page.getByRole('link', { name: 'Done (2)' })).toBeVisible();
	await api('POST', `/partnership-drafts/${withdrawn}/withdraw`, undefined, tutor.token);
	await page.getByRole('button', { name: `Decline the report about Ben ${run}` }).click();
	await page.getByRole('alertdialog').getByRole('button', { name: 'Decline' }).click();
	await expect(page.getByText('This report has changed in the meantime.')).toBeVisible();
	await page.getByRole('link', { name: 'Done (3)' }).click();
	const done = (name: string) => page.getByRole('article').filter({ hasText: `${name} ${run}` });
	await expect(done('Ben')).toContainText('Withdrawn on');
	await expect(done('Tom')).toContainText('Declined on');
	await expect(page.getByRole('button', { name: /^Accept/ })).toHaveCount(0);

	// Without scrolling sideways on a phone.
	await page.setViewportSize({ width: 390, height: 844 });
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});
