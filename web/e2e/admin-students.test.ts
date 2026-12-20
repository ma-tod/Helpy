import { e2eAdmin } from '../playwright.config';
import { adminToken, api, uniqueRun } from './api';
import { logIn, newMember, newParent, publicRequest, subjectId } from './helpers';
import { expect, test } from './test';

test('admin finds students, also those without a parent account', async ({ page }) => {
	const run = uniqueRun();
	const parent = await newParent(`Sabine ${run}`);
	await publicRequest(parent.token, [{ label: 'Maths', hours: 1 }], `Emil ${run}`);
	await api(
		'POST',
		'/students',
		{ name: `Nele ${run}`, gender: 'female', year: 6, email: `nele-${run}@outside.example.com` },
		await adminToken()
	);

	await logIn(page, e2eAdmin.email, e2eAdmin.password);
	await page
		.getByRole('navigation', { name: 'Main menu' })
		.getByRole('link', { name: 'Students' })
		.click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Students');
	// The parent finds the student too.
	await page.getByRole('searchbox').fill(`sabine ${run}`);
	await expect(page.getByRole('rowheader')).toHaveCount(1);
	const emil = page.getByRole('row', { name: `Emil ${run}` });
	await expect(emil).toContainText('Year 7');
	await expect(emil.getByRole('cell')).toHaveText([`Sabine ${run}`, '0', '1', 'Open']);

	await page.getByRole('searchbox').fill(String(run));
	await expect(page.getByRole('rowheader')).toHaveCount(2);
	await page.getByRole('link', { name: 'Without a parent account (1)' }).click();
	await expect(page.getByRole('rowheader')).toContainText([`Nele ${run}`]);
	await expect(page.getByRole('cell').first()).toHaveText('The school');

	// Cards on a phone, without scrolling sideways.
	await page.setViewportSize({ width: 390, height: 844 });
	await expect(page.getByRole('listitem').filter({ hasText: `Nele ${run}` })).toBeVisible();
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test('admin opens a student and deletes them with everything', async ({ page }) => {
	const run = uniqueRun();
	const admin = await adminToken();
	const parent = await newParent(`Sabine ${run}`);
	const requestId = await publicRequest(
		parent.token,
		[{ label: 'Maths', hours: 1 }],
		`Emil ${run}`
	);
	const { student_id } = await api<{ student_id: string }>(
		'GET',
		`/requests/${requestId}`,
		undefined,
		parent.token
	);
	await api('PATCH', `/students/${student_id}`, { admin_notes: 'Only on Tuesdays.' }, admin);
	const tutor = await newMember(`Jonas ${run}`);
	const { id: member_id } = await api<{ id: string }>(
		'GET',
		'/accounts/me',
		undefined,
		tutor.token
	);
	const { id: partnershipId } = await api<{ id: string }>(
		'POST',
		'/partnerships',
		{ student_id, member_id, subjects: [{ subject_id: await subjectId('German'), hours: 2 }] },
		admin
	);

	await logIn(page, e2eAdmin.email, e2eAdmin.password);
	await page.goto(`/admin/students?q=${run}`);
	await page.getByRole('link', { name: `Open: Emil ${run}` }).click();
	const title = page.getByRole('heading', { level: 1 });
	await expect(title).toHaveText(`Emil ${run}`);
	await expect(page.getByText('Only on Tuesdays.')).toBeVisible();
	await expect(page.getByRole('link', { name: `Sabine ${run}` })).toBeVisible();
	await expect(page.getByText("Parents don't see this student")).toHaveCount(0);

	// Both items are linked, and lead back to the student.
	const main = page.getByRole('main');
	await main.getByRole('link', { name: `Jonas ${run}` }).click();
	await expect(page).toHaveURL(`/admin/partnerships/${partnershipId}`);
	await page.getByRole('link', { name: `Emil ${run}` }).click();
	await expect(title).toHaveText(`Emil ${run}`);
	await main.getByRole('link', { name: 'Maths 1 h' }).click();
	await expect(page).toHaveURL(`/admin/requests/${requestId}`);
	await page.getByRole('link', { name: `Emil ${run}` }).click();
	await expect(title).toHaveText(`Emil ${run}`);

	await page.getByRole('button', { name: 'Delete' }).click();
	const dialog = page.getByRole('alertdialog');
	await expect(dialog).toContainText('1 request and 1 partnership');
	await expect(dialog).toContainText('end the partnership instead');
	await dialog.getByRole('button', { name: 'Delete' }).click();
	await expect(page.getByText(`Emil ${run} was deleted.`)).toBeVisible();
	await expect(page).toHaveURL('/admin/students');
	for (const path of [`/requests/${requestId}`, `/partnerships/${partnershipId}`]) {
		await expect(api('GET', path, undefined, admin)).rejects.toThrow();
	}
	expect((await page.goto(`/admin/students/${student_id}`))!.status()).toBe(404);
});

test('a student of the school says that parents see nothing', async ({ page }) => {
	const { id } = await api<{ id: string }>(
		'POST',
		'/students',
		{ name: `Nele ${uniqueRun()}`, gender: 'female', year: 6 },
		await adminToken()
	);
	await logIn(page, e2eAdmin.email, e2eAdmin.password);
	await page.goto(`/admin/students/${id}`);
	await expect(page.getByText("Parents don't see this student")).toBeVisible();
	await expect(page.getByText('No partnerships yet.')).toBeVisible();
	await expect(page.getByText('No requests yet.')).toBeVisible();
	await page.getByRole('button', { name: 'Delete' }).click();
	await expect(page.getByRole('alertdialog')).not.toContainText('also deletes');
});

test('admin adds a student and edits them', async ({ page }) => {
	const run = uniqueRun();
	await logIn(page, e2eAdmin.email, e2eAdmin.password);
	await page.goto('/admin/students');
	await page.getByRole('link', { name: 'Add student' }).click();
	const title = page.getByRole('heading', { level: 1 });
	await expect(title).toHaveText('Add student');
	await page.getByRole('button', { name: 'Add student' }).click();
	await expect(page.getByLabel('Name', { exact: true })).toHaveAccessibleDescription(
		'Please fill this in.'
	);
	await page.getByLabel('Name', { exact: true }).fill(`Nele ${run}`);
	await page.getByLabel('Gender').selectOption('female');
	await page.getByLabel('School year').selectOption('6');
	await page.getByLabel('Email address').fill(`nele-${run}@outside.example.com`);
	await page.getByRole('button', { name: 'Add student' }).click();
	await expect(page.getByText(`Nele ${run} was added.`)).toBeVisible();
	await expect(title).toHaveText(`Nele ${run}`);
	await expect(page.getByText("Parents don't see this student")).toBeVisible();

	await page.getByRole('link', { name: 'Edit' }).click();
	await expect(title).toHaveText('Edit student');
	await page.getByLabel('School year').selectOption('7');
	await page.getByLabel('Admin notes').fill('Only on Tuesdays.');
	// Removing the address isn't possible in the API yet; it must not look as if it worked.
	await page.getByLabel('Email address').fill('');
	await page.getByRole('button', { name: 'Save changes' }).click();
	await expect(page.getByLabel('Email address')).toHaveAccessibleDescription(
		"An email address can't be removed yet, only changed."
	);
	await expect(page.getByLabel('Admin notes')).toHaveValue('Only on Tuesdays.');
	await page.getByLabel('Email address').fill(`nele.s-${run}@outside.example.com`);
	await page.getByRole('button', { name: 'Save changes' }).click();
	await expect(page.getByText('Changes saved.')).toBeVisible();
	await expect(title).toHaveText(`Nele ${run}`);
	await expect(page.getByText('Year 7')).toBeVisible();
	await expect(page.getByText(`nele.s-${run}@outside.example.com`)).toBeVisible();
	await expect(page.getByText('Only on Tuesdays.')).toBeVisible();

	// Notes can be emptied again.
	await page.getByRole('link', { name: 'Edit' }).click();
	await page.getByLabel('Admin notes').fill('');
	await page.getByRole('button', { name: 'Save changes' }).click();
	await expect(title).toHaveText(`Nele ${run}`);
	await expect(page.getByText('Only on Tuesdays.')).toHaveCount(0);
});
