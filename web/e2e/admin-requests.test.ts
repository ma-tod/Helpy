import { e2eAdmin } from '../playwright.config';
import { adminToken, api, uniqueRun } from './api';
import { forwardedOffer, logIn, newMember, newParent, publicRequest } from './helpers';
import { expect, test } from './test';

test('admin finds requests by status and search', async ({ page }) => {
	const run = uniqueRun();
	const parent = await newParent(`Sabine ${run}`);
	const hours = [
		{ label: 'Maths', hours: 2 },
		{ label: 'German', hours: 1 }
	];
	const open = await publicRequest(parent.token, hours, `Emil ${run}`);
	const hidden = await publicRequest(parent.token, hours, `Lina ${run}`);
	const placed = await publicRequest(parent.token, hours, `Paul ${run}`);
	const admin = await adminToken();
	await api('PATCH', `/requests/${hidden}`, { visibility_status: 'hidden' }, admin);
	await api('POST', `/requests/${placed}/close`, { successful: true }, admin);
	const tutor = await newMember('Jonas Weber');
	await forwardedOffer(tutor.token, open, [{ label: 'Maths', hours: 2 }], 10);

	await logIn(page, e2eAdmin.email, e2eAdmin.password);
	const menu = page.getByRole('navigation', { name: 'Main menu' });
	await menu.getByRole('link', { name: /^Requests \(\d+ waiting\)/ }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Requests');

	// Searching by the parent finds all three, the hidden one first.
	await page.getByRole('searchbox').fill(`sabine ${run}`);
	const rows = page.getByRole('row').filter({ hasText: String(run) });
	await expect(rows).toHaveCount(3);
	await expect(rows.nth(0)).toContainText(`Lina ${run}`);
	await expect(rows.nth(0)).toContainText('Hidden');
	await expect(rows.nth(1)).toContainText(`Emil ${run}`);
	await expect(rows.nth(1)).toContainText('Maths 2 h');
	await expect(rows.nth(1).getByRole('cell').nth(2)).toHaveText('1');
	await expect(rows.nth(2)).toContainText('Successfully placed');

	const tabs = page.getByRole('navigation', { name: 'Filter requests' });
	await tabs.getByRole('link', { name: 'Closed (1)' }).click();
	await expect(rows).toHaveCount(1);
	await expect(page).toHaveURL(/status=closed&q=sabine/);
	await page.getByRole('searchbox').fill(`Emil ${run}`);
	await expect(page.getByText('No requests here.')).toBeVisible();
	await tabs.getByRole('link', { name: 'All (1)' }).click();
	await expect(rows).toHaveCount(1);

	// Once the parent's account is deleted, the request stays.
	const { id } = await api<{ id: string }>('GET', '/accounts/me', undefined, parent.token);
	await api('DELETE', `/accounts/${id}`, undefined, admin);
	await page.reload();
	await expect(rows).toContainText('Deleted account');
});

test('admin publishes, hides and closes a request', async ({ page }) => {
	const run = uniqueRun();
	const parent = await newParent(`Sabine ${run}`);
	const maths = [{ label: 'Maths', hours: 2 }];
	const id = await publicRequest(parent.token, maths, `Emil ${run}`, 'Fractions, please.');
	const admin = await adminToken();
	await api('PATCH', `/requests/${id}`, { visibility_status: 'hidden' }, admin);
	const tutor = await newMember('Jonas Weber');
	const seenByTutor = async () => {
		const { requests } = await api<{ requests: { id: string }[] }>(
			'GET',
			'/requests',
			undefined,
			tutor.token
		);
		return requests.some((r) => r.id === id);
	};

	await logIn(page, e2eAdmin.email, e2eAdmin.password);
	await page.goto(`/admin/requests?q=${run}`);
	await page.getByRole('link', { name: `Check: Emil ${run}` }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Request for Emil');
	await expect(page.getByText('Fractions, please.')).toBeVisible();
	await expect(page.getByRole('link', { name: `Sabine ${run}` })).toBeVisible();
	expect(await seenByTutor()).toBe(false);

	const hidden = page.getByRole('heading', { name: 'Still hidden' });
	await page.getByRole('button', { name: 'Publish' }).click();
	await expect(page.getByText('Published. Tutors can make offers now.')).toBeVisible();
	await expect(hidden).toBeHidden();
	expect(await seenByTutor()).toBe(true);
	await page.getByRole('button', { name: 'Hide' }).click();
	await expect(hidden).toBeVisible();
	await page.getByRole('button', { name: 'Publish' }).click();
	await expect(hidden).toBeHidden();
	// The history says who did it.
	await expect(page.getByText(`· Sabine ${run}`)).toBeVisible();

	// Reminding asks first; the history counts the mails (only tutors it suits, the test database has many).
	await page.getByRole('button', { name: 'Remind tutors' }).click();
	const reminder = page.getByRole('alertdialog');
	await expect(reminder).toContainText('Remind tutors about this request?');
	await reminder.getByRole('button', { name: 'Send reminder' }).click();
	await expect(page.getByText('Reminder sent.')).toBeVisible();
	await expect(reminder).toBeHidden();
	await expect(page.getByText(/^Tutors reminded \(\d+ emails?\)$/)).toBeVisible();

	// Closing needs an answer and declines the running offer.
	const offer = await forwardedOffer(tutor.token, id, maths, 10);
	await page.reload();
	await page.getByRole('button', { name: 'Close' }).click();
	const dialog = page.getByRole('alertdialog');
	await expect(dialog.getByText('1 running offer is declined')).toBeVisible();
	await expect(dialog.getByRole('button', { name: 'Close request' })).toBeDisabled();
	await dialog.getByRole('radio', { name: /^Yes, placed/ }).check();
	await dialog.getByRole('button', { name: 'Close request' }).click();
	await expect(page.getByText('Request closed.')).toBeVisible();
	await expect(dialog).toBeHidden();
	await expect(page.getByText('Successfully placed')).toBeVisible();
	await expect(page.getByText('Closed, tutoring found')).toBeVisible();
	await expect(
		page.getByRole('button', { name: /^(Hide|Publish|Close|Remind tutors)$/ })
	).toHaveCount(0);
	const { status } = await api<{ status: string }>('GET', `/offers/${offer}`, undefined, admin);
	expect(status).toBe('declined');

	// The tutor reads why.
	await page.context().clearCookies();
	await logIn(page, tutor.email);
	await page.goto(`/my-offers/${offer}`);
	await expect(page.getByText(/The school closed this request/)).toBeVisible();
});

test('a request closed meanwhile shows its new state; admins delete requests', async ({ page }) => {
	const parent = await newParent();
	const id = await publicRequest(parent.token, [{ label: 'Maths', hours: 1 }]);
	await logIn(page, e2eAdmin.email, e2eAdmin.password);
	await page.goto(`/admin/requests/${id}`);
	await expect(page.getByRole('button', { name: 'Hide' })).toBeVisible();
	await api('POST', `/requests/${id}/close`, { successful: false }, await adminToken());
	await page.getByRole('button', { name: 'Hide' }).click();
	await expect(page.getByText('The request was changed in the meantime.')).toBeVisible();
	await expect(page.getByText('Request closed')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Hide' })).toHaveCount(0);

	await page.getByRole('button', { name: 'Delete' }).click();
	await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
	await expect(page).toHaveURL('/admin/requests');
	expect((await page.goto(`/admin/requests/${id}`))!.status()).toBe(404);
});

test('admin edits a request; once closed only the notes', async ({ page }) => {
	const run = uniqueRun();
	const admin = await adminToken();
	const parent = await newParent();
	// One of the subjects is turned off later.
	const old = `Old subject ${run}`;
	const { id: oldId } = await api<{ id: string }>('POST', '/subjects', { label: old }, admin);
	const rows = [
		{ label: 'Maths', hours: 2 },
		{ label: old, hours: 1 }
	];
	const id = await publicRequest(parent.token, rows, `Emil ${run}`);
	const tutor = await newMember('Jonas Weber');
	await forwardedOffer(tutor.token, id, [{ label: 'Maths', hours: 2 }], 10);
	await api('PATCH', `/subjects/${oldId}`, { active: false }, admin);

	await logIn(page, e2eAdmin.email, e2eAdmin.password);
	await page.goto(`/admin/requests/${id}`);
	await page.getByRole('link', { name: 'Edit' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Edit request');
	await expect(page.getByText('1 offer is running')).toBeVisible();

	// The subject that was turned off doesn't get in the way of the notes.
	await expect(page.getByLabel('Subject').nth(1)).toHaveValue(oldId);
	await page.getByLabel('Admin notes').fill('Called the family.');
	await page.getByRole('button', { name: 'Save changes' }).click();
	await expect(page.getByText('Changes saved.')).toBeVisible();
	await expect(page.getByText('Called the family.').first()).toBeVisible();
	await expect(page.getByText('Admin notes changed')).toBeVisible();

	// Subjects: less Maths, German instead of the old one.
	await page.getByRole('link', { name: 'Edit' }).click();
	await page.getByRole('button', { name: 'Fewer hours' }).first().click();
	await page.getByLabel('Subject').nth(1).selectOption({ label: 'German' });
	await page.getByLabel('Info text').fill('Fractions.');
	await page.getByRole('button', { name: 'Save changes' }).click();
	await expect(page.getByText('Maths 1 h per week')).toBeVisible();
	await expect(page.getByText('German 1 h per week')).toBeVisible();
	await expect(page.getByRole('article')).toContainText('no longer fits the request');

	// Closed while the form is open: nothing is lost silently.
	await page.getByRole('link', { name: 'Edit' }).click();
	await page.getByLabel('Admin notes').fill('Placed elsewhere.');
	await api('POST', `/requests/${id}/close`, { successful: true }, admin);
	await page.getByRole('button', { name: 'Save changes' }).click();
	await expect(page.getByText('The request was closed in the meantime.')).toBeVisible();
	await page.reload();
	await expect(page.getByLabel('Subject')).toHaveCount(0);
	await page.getByLabel('Admin notes').fill('Placed elsewhere.');
	await page.getByRole('button', { name: 'Save changes' }).click();
	await expect(page).toHaveURL(`/admin/requests/${id}`);
	await expect(page.getByText('Placed elsewhere.').first()).toBeVisible();
});

test('admin creates a request for a student and decides about its offers', async ({ page }) => {
	const run = uniqueRun();
	const admin = await adminToken();
	const parent = await newParent(`Sabine ${run}`);
	await api('POST', '/students', { name: `Emil ${run}`, gender: 'male', year: 7 }, parent.token);

	await logIn(page, e2eAdmin.email, e2eAdmin.password);
	await page.goto('/admin/requests');
	await page.getByRole('link', { name: 'New request' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('New request');
	await page.getByRole('button', { name: 'More hours' }).click();
	await page.getByRole('button', { name: 'Create request' }).click();
	const student = page.getByRole('button', { name: /^Student:/ });
	await expect(student).toBeFocused();
	await expect(student).toHaveAttribute('aria-invalid', 'true');
	await student.click();
	const dialog = page.getByRole('dialog');
	// The parent's name finds the student too.
	await dialog.getByRole('searchbox').fill(`sabine ${run}`);
	await expect(dialog.getByRole('listitem')).toHaveCount(1);
	await dialog.getByRole('button', { name: `Emil ${run}` }).click();
	await expect(dialog).toBeHidden();
	await expect(student).toContainText(`Emil ${run}`);
	await page.getByLabel('Subject').selectOption({ label: 'Maths' });
	await page.getByRole('button', { name: 'Create request' }).click();

	// It starts hidden, like every request.
	await expect(page.getByText('Request created.')).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Still hidden' })).toBeVisible();
	await page.getByRole('button', { name: 'Publish' }).click();
	await expect(page.getByText('No offers yet.')).toBeVisible();
	const id = page.url().split('/').pop()!;

	// There is nobody to forward an offer to.
	const tutor = await newMember(`Jonas ${run}`);
	const { subjects } = await api<{ subjects: { subject_id: string; hours: number }[] }>(
		'GET',
		`/requests/${id}`,
		undefined,
		admin
	);
	await api('POST', '/offers', { request_id: id, subjects, price: 10 }, tutor.token);
	await page.reload();
	const offer = page.getByRole('article');
	await expect(offer).toContainText('The school made this request');
	await expect(offer.getByRole('button')).toHaveText(['Accept', 'Decline']);
	await offer.getByRole('button', { name: /^Accept/ }).click();
	await page.getByRole('alertdialog').getByRole('button', { name: 'Accept' }).click();
	await expect(page.getByText('Successfully placed')).toBeVisible();

	// The parents get the partnership, as the page said, but never saw the request.
	const { partnerships } = await api<{ partnerships: unknown[] }>(
		'GET',
		'/partnerships',
		undefined,
		parent.token
	);
	expect(partnerships).toHaveLength(1);
	await expect(api('GET', `/requests/${id}`, undefined, parent.token)).rejects.toThrow();
});

test('admin adds a missing student while creating a request', async ({ page }) => {
	const run = uniqueRun();
	await logIn(page, e2eAdmin.email, e2eAdmin.password);
	await page.goto('/admin/requests/new');
	const dialog = page.getByRole('dialog');
	await page.getByLabel('Subject').selectOption({ label: 'German' });
	await page.getByLabel('Info text').fill('Essays.');

	await page.getByRole('button', { name: /^Student:/ }).click();
	await dialog.getByRole('searchbox').fill(`Nora ${run}`);
	await expect(dialog.getByText('Nobody found.')).toBeVisible();
	await dialog.getByRole('button', { name: 'Add student' }).click();
	// The searched name is already there.
	await expect(dialog.getByLabel('Name', { exact: true })).toHaveValue(`Nora ${run}`);
	await dialog.getByRole('button', { name: 'Add student' }).click();
	await expect(dialog.getByLabel('Gender')).toHaveAttribute('aria-invalid', 'true');
	await dialog.getByLabel('Gender').selectOption('female');
	await dialog.getByLabel('School year').selectOption('8');
	await dialog.getByRole('button', { name: 'Add student' }).click();
	await expect(dialog).toBeHidden();

	// Picked right away, and the rest of the form is still there.
	await expect(page.getByRole('button', { name: `Student: Nora ${run}` })).toBeVisible();
	await expect(page.getByLabel('Info text')).toHaveValue('Essays.');
	await page.getByRole('button', { name: 'Create request' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Request for Nora');
	await expect(page.getByText('German 1 h per week')).toBeVisible();
	await expect(page.getByText('Essays.')).toBeVisible();
});
