import { e2eAdmin } from '../playwright.config';
import { adminToken, api, uniqueRun } from './api';
import { logIn, newMember, newParent, publicRequest, subjectId } from './helpers';
import { expect, test } from './test';

test('admin adds, renames and turns off a subject', async ({ page }) => {
	const run = uniqueRun();
	await logIn(page, e2eAdmin.email, e2eAdmin.password);
	await page
		.getByRole('navigation', { name: 'Main menu' })
		.getByRole('link', { name: 'Subjects' })
		.click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Subjects');

	const name = page.getByLabel('Name', { exact: true });
	await page.getByRole('button', { name: 'Add subject' }).click();
	await expect(name).toHaveAccessibleDescription('Please fill this in.');
	await name.fill(' maths');
	await page.getByRole('button', { name: 'Add subject' }).click();
	await expect(name).toHaveAccessibleDescription('There already is a subject with this name.');
	await name.fill(`Chemistri ${run}`);
	await page.getByRole('button', { name: 'Add subject' }).click();
	await expect(page.getByText('Subject added.')).toBeVisible();
	await expect(name).toHaveValue('');

	await page.getByRole('button', { name: `Rename Chemistri ${run}` }).click();
	const dialog = page.getByRole('dialog');
	await expect(dialog.getByLabel('Name')).toHaveValue(`Chemistri ${run}`);
	await dialog.getByLabel('Name').fill('Maths');
	await dialog.getByRole('button', { name: 'Rename' }).click();
	await expect(dialog.getByLabel('Name')).toHaveAttribute('aria-invalid', 'true');
	await dialog.getByLabel('Name').fill(`Chemistry ${run}`);
	await dialog.getByRole('button', { name: 'Rename' }).click();
	await expect(page.getByText('Subject renamed.')).toBeVisible();
	await expect(dialog).toBeHidden();

	// What depends on it is there to see before turning it off.
	const label = `Chemistry ${run}`;
	const id = await subjectId(label);
	const tutor = await newMember(`Jonas ${run}`);
	await api('PATCH', '/accounts/me', { subjects: [id] }, tutor.token);
	const parent = await newParent();
	const request = await publicRequest(parent.token, [{ label, hours: 1 }]);
	await page.reload();
	const row = page.getByRole('listitem').filter({ hasText: label });
	await expect(row).toContainText('1 open request, 1 tutor');

	// Something typed elsewhere on the page survives the switch.
	await name.fill('Biology');
	const toggle = row.getByRole('switch', { name: `${label} active` });
	await expect(toggle).toBeChecked();
	await toggle.click();
	await expect(toggle).not.toBeChecked();
	await expect(row).toContainText('Turned off');
	await expect(name).toHaveValue('Biology');

	// The name is still taken, and nobody can pick it any more; the request goes on.
	await name.fill(label);
	await page.getByRole('button', { name: 'Add subject' }).click();
	await expect(name).toHaveAccessibleDescription(/turned off/);
	await expect(
		api('PATCH', '/accounts/me', { subjects: [id] }, (await newMember('Mira')).token)
	).rejects.toThrow();
	await api(
		'POST',
		'/offers',
		{ request_id: request, subjects: [{ subject_id: id, hours: 1 }], price: 10 },
		tutor.token
	);

	await toggle.click();
	await expect(toggle).toBeChecked();
	const subjects = await api<{ id: string; active: boolean }[]>(
		'GET',
		'/subjects',
		undefined,
		await adminToken()
	);
	expect(subjects.find((s) => s.id === id)?.active).toBe(true);

	await page.setViewportSize({ width: 390, height: 844 });
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});
