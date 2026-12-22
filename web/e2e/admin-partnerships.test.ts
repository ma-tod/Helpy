import { e2eAdmin } from '../playwright.config';
import { adminToken, api, uniqueRun } from './api';
import { forwardedOffer, logIn, newMember, newParent, publicRequest, subjectId } from './helpers';
import { expect, test } from './test';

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
	const run = uniqueRun();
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

test('admin ends a partnership and deletes it', async ({ page }) => {
	const run = uniqueRun();
	const parent = await newParent(`Sabine ${run}`);
	const tutor = await newMember(`Jonas ${run}`);
	const hours = [{ label: 'Maths', hours: 2 }];
	const request = await publicRequest(parent.token, hours, `Emil ${run}`);
	const offer = await forwardedOffer(tutor.token, request, hours, 10);
	await api('POST', `/offers/${offer}/accept`, undefined, parent.token);

	await logIn(page, e2eAdmin.email, e2eAdmin.password);
	await page.goto(`/admin/partnerships?q=${run}`);
	await page.getByRole('link', { name: `Open: Emil ${run} and Jonas ${run}` }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Emil and Jonas');
	await expect(page.getByText('€10 per hour')).toBeVisible();
	for (const { email } of [parent, tutor]) {
		await expect(page.getByRole('link', { name: email })).toBeVisible();
	}
	await expect(page.getByRole('link', { name: `Jonas ${run}` })).toHaveAttribute(
		'href',
		/^\/admin\/tutors\//
	);
	await expect(page.getByRole('link', { name: 'Offer', exact: true })).toHaveAttribute(
		'href',
		`/admin/requests/${request}`
	);
	// The history says who accepted it.
	await expect(page.getByText(`· Sabine ${run}`)).toBeVisible();

	const dialog = page.getByRole('alertdialog');
	await page.getByRole('button', { name: 'End partnership' }).click();
	await expect(dialog).toContainText("The hours don't go back to the request");
	await dialog.getByRole('button', { name: 'End partnership' }).click();
	await expect(dialog.getByLabel('Reason')).toBeFocused();
	await dialog.getByLabel('Reason').fill('Exams are over.');
	await dialog.getByRole('button', { name: 'End partnership' }).click();
	await expect(page.getByText('Partnership ended.')).toBeVisible();
	await expect(dialog).toBeHidden();
	await expect(page.getByText('Exams are over.').first()).toBeVisible();
	await expect(page.getByRole('button', { name: 'End partnership' })).toHaveCount(0);

	await page.getByRole('button', { name: 'Delete' }).click();
	await expect(dialog).toContainText('Only for entries made by mistake');
	await dialog.getByRole('button', { name: 'Delete' }).click();
	await expect(page).toHaveURL('/admin/partnerships');
	const { partnerships } = await api<{ partnerships: unknown[] }>(
		'GET',
		'/partnerships',
		undefined,
		parent.token
	);
	expect(partnerships).toEqual([]);
});

test('a partnership whose parent and request are gone still opens', async ({ page }) => {
	const run = uniqueRun();
	const admin = await adminToken();
	const parent = await newParent(`Sabine ${run}`);
	const tutor = await newMember(`Jonas ${run}`);
	const hours = [{ label: 'Maths', hours: 1 }];
	const request = await publicRequest(parent.token, hours, `Emil ${run}`);
	const offer = await forwardedOffer(tutor.token, request, hours, 10);
	const { partnership_id } = await api<{ partnership_id: string }>(
		'POST',
		`/offers/${offer}/accept`,
		undefined,
		parent.token
	);
	await api('DELETE', `/requests/${request}`, undefined, admin);
	const { id } = await api<{ id: string }>('GET', '/accounts/me', undefined, parent.token);
	await api('DELETE', `/accounts/${id}`, undefined, admin);

	await logIn(page, e2eAdmin.email, e2eAdmin.password);
	await page.goto(`/admin/partnerships/${partnership_id}`);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Emil and Jonas');
	await expect(page.getByText('Deleted account', { exact: true })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Offer', exact: true })).toHaveCount(0);
	await expect(page.getByRole('link', { name: `Sabine ${run}` })).toHaveCount(0);
});

test('admin edits a partnership; once ended only the notes', async ({ page }) => {
	const run = uniqueRun();
	const parent = await newParent(`Sabine ${run}`);
	const tutor = await newMember(`Jonas ${run}`);
	const { id: tutorId } = await api<{ id: string }>('GET', '/accounts/me', undefined, tutor.token);
	const id = await partnership(parent.token, tutorId, `Lina ${run}`);

	await logIn(page, e2eAdmin.email, e2eAdmin.password);
	await page.goto(`/admin/partnerships/${id}`);
	await page.getByRole('link', { name: 'Edit' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Edit partnership');
	await page.getByRole('button', { name: 'More hours' }).click();
	await page.getByRole('button', { name: 'Add subject' }).click();
	await page.getByLabel('Subject').nth(1).selectOption({ label: 'Maths' });
	await page.getByRole('button', { name: 'Save changes' }).click();
	await expect(page.getByLabel('Subject').nth(1)).toHaveAttribute('aria-invalid', 'true');
	await page.getByLabel('Subject').nth(1).selectOption({ label: 'German' });
	await page.getByLabel('Admin notes').fill('Called the family.');
	await page.getByRole('button', { name: 'Save changes' }).click();

	await expect(page.getByText('Changes saved.')).toBeVisible();
	await expect(page.getByText('Maths 3 h per week')).toBeVisible();
	await expect(page.getByText('German 1 h per week')).toBeVisible();
	const history = page.locator('ol').filter({ hasText: 'Subjects changed' });
	await expect(history).toContainText('Maths: 2 h');
	await expect(history).toContainText('Admin notes changed');
	await expect(page.getByText('Called the family.').first()).toBeVisible();

	// The tutor ends it while the form is open.
	await page.getByRole('link', { name: 'Edit' }).click();
	await page.getByRole('button', { name: 'More hours' }).first().click();
	await api('POST', `/partnerships/${id}/end`, { end_reason: 'Moved away.' }, tutor.token);
	await page.getByRole('button', { name: 'Save changes' }).click();
	await expect(page.getByText('The partnership ended in the meantime.')).toBeVisible();
	await page.reload();
	await expect(page.getByLabel('Subject')).toHaveCount(0);
	await page.getByLabel('Admin notes').fill('Said goodbye.');
	await page.getByRole('button', { name: 'Save changes' }).click();
	await expect(page).toHaveURL(`/admin/partnerships/${id}`);
	await expect(page.getByText('Said goodbye.').first()).toBeVisible();

	// The tutor learns nothing about the notes.
	await page.context().clearCookies();
	await logIn(page, tutor.email);
	await page.goto(`/partnerships/${id}`);
	await expect(page.getByText('Subjects changed')).toBeVisible();
	await expect(page.getByText(/notes|goodbye/i)).toHaveCount(0);
});

test('admin creates a partnership without a request', async ({ page }) => {
	const run = uniqueRun();
	const admin = await adminToken();
	const parent = await newParent(`Sabine ${run}`);
	await api('POST', '/students', { name: `Lina ${run}`, gender: 'female', year: 7 }, parent.token);
	const tutor = await newMember(`Jonas ${run}`);
	await newMember(`Mira ${run}`);
	const { id } = await api<{ id: string }>('GET', '/accounts/me', undefined, tutor.token);
	await api('PATCH', `/accounts/${id}`, { subjects: [await subjectId('German')] }, admin);
	const leaving = await newMember(`Lukas ${run}`);
	const { id: leavingId } = await api<{ id: string }>(
		'GET',
		'/accounts/me',
		undefined,
		leaving.token
	);

	await logIn(page, e2eAdmin.email, e2eAdmin.password);
	await page.goto('/admin/partnerships');
	await page.getByRole('link', { name: 'New partnership' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('New partnership');
	await page.getByRole('button', { name: 'Create partnership' }).click();
	const student = page.getByRole('button', { name: /^Student:/ });
	const picker = page.getByRole('button', { name: /^Tutor:/ });
	await expect(student).toBeFocused();
	await expect(picker).toHaveAttribute('aria-invalid', 'true');

	const dialog = page.getByRole('dialog');
	await student.click();
	await dialog.getByRole('searchbox').fill(`Lina ${run}`);
	await dialog.getByRole('button', { name: `Lina ${run}` }).click();
	await expect(student).toContainText(`Year 7 · Sabine ${run}`);
	await picker.click();
	// The search finds subjects too, not only names.
	await dialog.getByRole('searchbox').fill('german');
	await expect(dialog.getByRole('button', { name: `Jonas ${run}` })).toBeVisible();
	await expect(dialog.getByRole('button', { name: `Mira ${run}` })).toHaveCount(0);
	await dialog.getByRole('button', { name: `Jonas ${run}` }).click();
	await expect(picker).toContainText('Year 11 · German');
	await page.getByLabel('Subject', { exact: true }).selectOption({ label: 'German' });
	await page.getByRole('button', { name: 'More hours' }).click();
	await page.getByLabel('Message to the tutor (optional)').fill('Lina starts on Monday.');
	await page.getByRole('button', { name: 'Create partnership' }).click();

	await expect(page.getByText('Partnership created.')).toBeVisible();
	await expect(page.getByText('Message to the tutor: Lina starts on Monday.')).toBeVisible();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Lina and Jonas');
	await expect(page.getByText('German 2 h per week')).toBeVisible();
	await expect(page.getByText('Added by the school')).toBeVisible();
	// Both sides see it.
	for (const { token } of [parent, tutor]) {
		const { partnerships } = await api<{ partnerships: unknown[] }>(
			'GET',
			'/partnerships',
			undefined,
			token
		);
		expect(partnerships).toHaveLength(1);
	}

	// A tutor deleted while the form is open.
	await page.goto('/admin/partnerships/new');
	await student.click();
	await dialog.getByRole('searchbox').fill(`Lina ${run}`);
	await dialog.getByRole('button', { name: `Lina ${run}` }).click();
	await picker.click();
	await dialog.getByRole('searchbox').fill(`Lukas ${run}`);
	await dialog.getByRole('button', { name: `Lukas ${run}` }).click();
	await page.getByLabel('Subject', { exact: true }).selectOption({ label: 'Maths' });
	await api('DELETE', `/accounts/${leavingId}`, undefined, admin);
	await page.getByRole('button', { name: 'Create partnership' }).click();
	await expect(page.getByText('Something changed in the meantime.')).toBeVisible();
	await expect(student).toContainText(`Lina ${run}`);
});
