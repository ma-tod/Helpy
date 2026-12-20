import { e2eAdmin } from '../playwright.config';
import { adminToken, api, uniqueEmail, uniqueRun } from './api';
import {
	forwardedOffer,
	logIn,
	newMember,
	newParent,
	PASSWORD,
	publicRequest,
	subjectId
} from './helpers';
import { expect, test } from './test';

test('admin finds tutors by status and search', async ({ page }) => {
	// Names of their own, so accounts of other tests don't get in the way.
	const run = uniqueRun();
	const waiting = uniqueEmail('waiting');
	await api('POST', '/accounts/register', {
		privileges: 'member',
		name: `Tom ${run}`,
		email: waiting,
		password: PASSWORD,
		gender: 'male',
		year: 10,
		tos_agreed: true
	});
	const aylin = await newMember(`Aylin ${run}`);
	await api('PATCH', '/accounts/me', { subjects: [await subjectId('Maths')] }, aylin.token);
	const parent = await newParent();
	for (const title of ['first', 'second']) {
		const request = await publicRequest(parent.token, [{ label: 'Maths', hours: 1 }], title);
		const offer = await forwardedOffer(aylin.token, request, [{ label: 'Maths', hours: 1 }], 8);
		// One becomes a partnership, the other stays a running offer.
		if (title === 'first') await api('POST', `/offers/${offer}/accept`, undefined, parent.token);
	}

	await logIn(page, e2eAdmin.email, e2eAdmin.password);
	// The menu tells how many accounts are waiting.
	await page.getByRole('link', { name: /^Tutors \(\d+/ }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tutors');

	// Filters while typing; the address keeps up, so the view survives a reload.
	const search = page.getByRole('searchbox', { name: 'Search name or email' });
	const rows = page.getByRole('row');
	await search.fill(String(run));
	await expect(rows).toHaveCount(3);
	// Waiting ones first.
	await expect(rows.nth(1)).toContainText(`Tom ${run}`);
	await expect(rows.nth(1)).toContainText('Year 10');
	await expect(rows.nth(1)).toContainText(waiting);
	await expect(rows.nth(1)).toContainText('Waiting for approval');
	await expect(rows.nth(2)).toContainText('Approved');
	const cells = rows.nth(2).getByRole('cell');
	await expect(cells.nth(0)).toHaveText('Maths');
	await expect(cells.nth(1)).toHaveText('1');
	await expect(cells.nth(2)).toHaveText('1');
	await expect(page).toHaveURL(new RegExp(`q=${run}`));
	await page.reload();
	await expect(search).toHaveValue(String(run));
	await expect(rows).toHaveCount(3);

	// The tabs keep the search, and the search keeps the tab.
	await page.getByRole('link', { name: 'Waiting (1)' }).click();
	await expect(rows).toHaveCount(2);
	await page.getByRole('link', { name: 'Declined (0)' }).click();
	await expect(page.getByText('No accounts here.')).toBeVisible();
	await page.getByRole('link', { name: 'Approved (1)' }).click();
	await expect(rows).toHaveCount(2);
	await search.fill(`Tom ${run}`);
	await expect(page.getByRole('link', { name: 'Approved (0)' })).toHaveAttribute(
		'aria-current',
		'page'
	);
	await expect(page).toHaveURL(/status=approved&q=Tom/);

	// The menu link starts over.
	await page.getByRole('link', { name: /^Tutors \(\d+/ }).click();
	await expect(search).toHaveValue('');
});

test('only admins see the accounts', async ({ page }) => {
	const { email } = await newMember('Jonas Weber');
	await logIn(page, email);
	for (const path of ['/admin/accounts', '/admin/tutors']) {
		await page.goto(path);
		await expect(page).toHaveURL('/');
	}
});

test('the search works without JavaScript too', async ({ browser }) => {
	const run = uniqueRun();
	await newMember(`Nele ${run}`);
	const context = await browser.newContext({ javaScriptEnabled: false });
	const page = await context.newPage();
	await logIn(page, e2eAdmin.email, e2eAdmin.password);
	await page.goto('/admin/tutors?status=approved');
	await page.getByRole('searchbox').fill(`Nele ${run}`);
	await page.getByRole('searchbox').press('Enter');
	await expect(page).toHaveURL(/status=approved&q=Nele/);
	await expect(page.getByRole('row')).toHaveCount(2);
	await context.close();
});

test('the other accounts have their own list, without tutors', async ({ page }) => {
	const run = uniqueRun();
	const parent = await newParent(`Sabine ${run}`);
	await publicRequest(parent.token, [{ label: 'German', hours: 1 }]);
	await newMember(`Jonas ${run}`);
	await logIn(page, e2eAdmin.email, e2eAdmin.password);
	await page.goto(`/admin/accounts?q=${run}`);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Accounts');
	const rows = page.getByRole('row');
	await expect(rows).toHaveCount(2);
	await expect(rows.nth(1)).toContainText(`Sabine ${run}`);
	const cells = rows.nth(1).getByRole('cell');
	await expect(cells.nth(0)).toHaveText('Looking for tutoring');
	await expect(cells.nth(1)).toHaveText('1');
	await expect(cells.nth(2)).toHaveText('1');

	// Admins are listed here too.
	await page.getByRole('searchbox').fill(e2eAdmin.email);
	await expect(rows).toHaveCount(2);
	await expect(rows.nth(1)).toContainText('Admin');
});

test('a tutor with many subjects: the first three and how many more', async ({ page }) => {
	const run = uniqueRun();
	const admin = await adminToken();
	const tutor = await newMember(`Mira ${run}`);
	const labels = ['A', 'B', 'C', 'D', 'E'].map((letter) => `${letter}-${run}`);
	const subjects = await Promise.all(
		labels.map((label) => api<{ id: string }>('POST', '/subjects', { label }, admin))
	);
	const ids = subjects.map((s) => s.id);
	await api('PATCH', '/accounts/me', { subjects: ids }, tutor.token);
	// Turned off again to keep them out of the other tests' forms.
	for (const id of ids) await api('PATCH', `/subjects/${id}`, { active: false }, admin);

	await logIn(page, e2eAdmin.email, e2eAdmin.password);
	await page.goto(`/admin/tutors?q=${run}`);
	const short = page.getByTitle(labels.join(', '));
	await expect(short).toHaveText(`${labels.slice(0, 3).join(', ')} +2`);
	// Phones have no tooltip, but room for all of them.
	await page.setViewportSize({ width: 390, height: 844 });
	await expect(page.getByRole('definition').filter({ hasText: labels[4] })).toBeVisible();
});

test('admin declines a tutor, approves them after all and keeps notes', async ({ page }) => {
	const run = uniqueRun();
	const email = uniqueEmail('applicant');
	const { id } = await api<{ id: string }>('POST', '/accounts/register', {
		privileges: 'member',
		name: `Tom ${run}`,
		email,
		password: PASSWORD,
		gender: 'male',
		year: 10,
		subjects: [await subjectId('Maths')],
		application: 'I like explaining things.',
		tos_agreed: true
	});
	await logIn(page, e2eAdmin.email, e2eAdmin.password);
	await page.goto(`/admin/tutors?q=${run}`);
	await page.getByRole('link', { name: `Check: Tom ${run}` }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Tom ${run}`);
	await expect(page.getByText('I like explaining things.')).toBeVisible();
	await expect(page.getByRole('definition').filter({ hasText: 'Maths' })).toBeVisible();

	// Declining asks first.
	const dialog = page.getByRole('alertdialog');
	await page.getByRole('button', { name: 'Decline' }).click();
	await dialog.getByRole('button', { name: 'Cancel' }).click();
	await expect(dialog).toBeHidden();
	await expect(page.getByRole('heading', { name: 'May Tom join?' })).toBeVisible();
	await page.getByRole('button', { name: 'Decline' }).click();
	await dialog.getByRole('button', { name: 'Decline' }).click();
	await expect(page.getByRole('heading', { name: 'Tom is declined' })).toBeVisible();

	// Notes are only changed on the edit page.
	await expect(page.getByLabel('Admin notes')).toHaveCount(0);
	await page.getByRole('link', { name: 'Edit' }).click();
	await page.getByLabel('Admin notes').fill('Recommended by Ms Vogel.');
	await page.getByRole('button', { name: 'Save changes' }).click();
	await expect(page.getByText('Changes saved.')).toBeVisible();

	await page.getByRole('button', { name: 'Approve after all' }).click();
	await expect(page.getByText('Tom is approved.')).toBeVisible();
	await expect(page.getByRole('button', { name: /Approve|Decline/ })).toHaveCount(0);
	await page.reload();
	await expect(page.getByText('Recommended by Ms Vogel.')).toBeVisible();

	// The other list's address leads to the right one; unknown accounts don't exist.
	await page.goto(`/admin/accounts/${id}`);
	await expect(page).toHaveURL(`/admin/tutors/${id}`);
	for (const path of ['/admin/tutors/000000000000000000000000', `/admin/other/${id}`]) {
		expect((await page.goto(path))!.status()).toBe(404);
	}

	// The tutor gets in now.
	await page.context().clearCookies();
	await logIn(page, email);
});

test('two admins: the later decision is refused', async ({ page }) => {
	const { id } = await api<{ id: string }>('POST', '/accounts/register', {
		privileges: 'teacher',
		name: 'Petra Vogel',
		email: uniqueEmail('teacher'),
		password: PASSWORD,
		gender: 'female',
		tos_agreed: true
	});
	await logIn(page, e2eAdmin.email, e2eAdmin.password);
	await page.goto(`/admin/accounts/${id}`);
	await expect(page.getByRole('heading', { name: 'May Petra join?' })).toBeVisible();
	await api('PATCH', `/accounts/${id}`, { approval_status: 'approved' }, await adminToken());
	await page.getByRole('button', { name: 'Decline' }).click();
	await page.getByRole('alertdialog').getByRole('button', { name: 'Decline' }).click();
	await expect(page.getByText('Someone else decided on this account.')).toBeVisible();
});

test('admin creates a tutor and edits them', async ({ page }) => {
	const run = uniqueRun();
	const taken = await newMember('Jonas Weber');
	const email = uniqueEmail('created');
	await logIn(page, e2eAdmin.email, e2eAdmin.password);
	await page.goto('/admin/tutors');
	await page.getByRole('link', { name: 'Create account' }).click();
	await expect(page.getByRole('radio', { name: /^Tutor/ })).toBeChecked();

	// Every problem at once.
	await page.getByRole('button', { name: 'Create account' }).click();
	await expect(page.getByLabel('Name')).toHaveAccessibleDescription('Please fill this in.');
	await expect(page.getByLabel('School year')).toHaveAttribute('aria-invalid', 'true');

	await page.getByLabel('Name').fill(`Tom ${run}`);
	await page.getByLabel('Gender').selectOption('male');
	await page.getByLabel('Email address').fill(taken.email);
	await page.getByLabel('Password').fill(PASSWORD);
	await page.getByLabel('School year').selectOption('10');
	await page.getByLabel('Maths').check();
	await page.getByRole('button', { name: 'Create account' }).click();
	await expect(page.getByLabel('Email address')).toHaveAttribute('aria-invalid', 'true');
	// The form moves the focus to the problem; typing before that would end up in the wrong field.
	await expect(page.getByLabel('Email address')).toBeFocused();
	await page.getByLabel('Email address').fill(email);
	await page.getByLabel('Password').fill(PASSWORD);
	await page.getByRole('button', { name: 'Create account' }).click();

	await expect(page.getByText('Account created.')).toBeVisible();
	await expect(page).toHaveURL(/\/admin\/tutors\/[0-9a-f]{24}$/);
	await expect(page.getByText('Approved', { exact: true })).toBeVisible();
	await expect(page.getByText('Not accepted yet')).toBeVisible();

	await page.getByRole('link', { name: 'Edit' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Edit account');
	await expect(page.getByLabel('Maths')).toBeChecked();
	await page.getByLabel('Name').fill(`Tom Berger ${run}`);
	await page.getByLabel('School year').selectOption('11');
	await page.getByLabel('German').check();
	await page.getByRole('button', { name: 'Save changes' }).click();
	await expect(page.getByText('Changes saved.')).toBeVisible();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Tom Berger ${run}`);
	await expect(page.getByRole('definition').filter({ hasText: 'Year 11' })).toBeVisible();
	await expect(page.getByRole('definition').filter({ hasText: 'German, Maths' })).toBeVisible();

	// The person can log in and accepts the terms first.
	await page.context().clearCookies();
	await page.goto('/login');
	await page.getByLabel('Email address').fill(email);
	await page.getByLabel('Password').fill(PASSWORD);
	await page.getByRole('button', { name: 'Log in' }).click();
	await expect(page).toHaveURL('/terms/accept');
});

test('admin creates another admin; the fields follow the role', async ({ page }) => {
	await logIn(page, e2eAdmin.email, e2eAdmin.password);
	await page.goto('/admin/accounts');
	await page.getByRole('link', { name: 'Create account' }).click();
	await expect(page.getByRole('radio', { name: /^Parent or student/ })).toBeChecked();
	await page.getByRole('radio', { name: /^Tutor/ }).check();
	await expect(page.getByLabel('School year')).toBeVisible();
	await page.getByRole('radio', { name: /^Admin/ }).check();
	await expect(page.getByLabel('School year')).toHaveCount(0);
	await expect(page.getByLabel('Maths')).toHaveCount(0);
	await page.getByLabel('Name').fill('Karin Vogt');
	await page.getByLabel('Gender').selectOption('female');
	await page.getByLabel('Email address').fill(uniqueEmail('admin'));
	await page.getByLabel('Password').fill(PASSWORD);
	await page.getByRole('button', { name: 'Create account' }).click();
	await expect(page).toHaveURL(/\/admin\/accounts\/[0-9a-f]{24}$/);
	await expect(page.getByRole('definition').filter({ hasText: /^Admin$/ })).toBeVisible();
});

test("editing an account keeps the person's info for the school", async ({ page }) => {
	const run = uniqueRun();
	const parent = await newParent(`Sabine ${run}`);
	const info = { admin_info: 'Please email.' };
	const { id } = await api<{ id: string }>('PATCH', '/accounts/me', info, parent.token);
	await api('PATCH', `/accounts/${id}`, { admin_notes: 'Old note.' }, await adminToken());
	await logIn(page, e2eAdmin.email, e2eAdmin.password);
	// The other list's address leads to the right one.
	await page.goto(`/admin/tutors/${id}/edit`);
	await expect(page).toHaveURL(`/admin/accounts/${id}/edit`);
	await page.getByLabel('Name').fill(`Sabine Krüger ${run}`);
	await expect(page.getByLabel('Admin notes')).toHaveValue('Old note.');
	await page.getByLabel('Admin notes').fill('New note.');
	await page.getByRole('button', { name: 'Save changes' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Sabine Krüger ${run}`);
	await expect(page.getByText('Please email.')).toBeVisible();
	await expect(page.getByText('New note.')).toBeVisible();
});

test('admin deletes a parent and picks which students go too', async ({ page }) => {
	const run = uniqueRun();
	const parent = await newParent(`Sabine ${run}`);
	const me = await api<{ id: string }>('GET', '/accounts/me', undefined, parent.token);
	const maths = [{ label: 'Maths', hours: 2 }];
	const emilsRequest = await publicRequest(parent.token, maths, `Emil ${run}`);
	const linasRequest = await publicRequest(parent.token, maths, `Lina ${run}`);
	await logIn(page, e2eAdmin.email, e2eAdmin.password);
	await page.goto(`/admin/accounts/${me.id}`);

	const dialog = page.getByRole('alertdialog');
	const emil = dialog.getByRole('checkbox', { name: `Emil ${run}` });
	await page.getByRole('button', { name: 'Delete' }).click();
	await expect(emil).not.toBeChecked();
	await expect(dialog.getByRole('checkbox', { name: `Lina ${run}` })).not.toBeChecked();
	await expect(dialog.getByText('Year 7, 1 open request')).toHaveCount(2);
	await emil.check();
	// Cancelling deletes nothing and forgets the ticks.
	await dialog.getByRole('button', { name: 'Cancel' }).click();
	await expect(dialog).toBeHidden();
	await page.getByRole('button', { name: 'Delete' }).click();
	await expect(emil).not.toBeChecked();
	await emil.check();
	await dialog.getByRole('button', { name: 'Delete account' }).click();
	await expect(page).toHaveURL('/admin/accounts');
	await expect(page.getByText(`Sabine ${run}'s account is deleted.`)).toBeVisible();
	await page.goto(`/admin/accounts?q=${run}`);
	await expect(page.getByText('No accounts here.')).toBeVisible();
	expect((await page.goto(`/admin/accounts/${me.id}`))!.status()).toBe(404);

	// Emil's request went with him, Lina and hers stay.
	const token = await adminToken();
	const { requests } = await api<{ requests: { id: string }[] }>(
		'GET',
		'/requests',
		undefined,
		token
	);
	const ids = requests.map((r) => r.id);
	expect(ids).toContain(linasRequest);
	expect(ids).not.toContain(emilsRequest);
});

test('a student deleted meanwhile stops the deletion of the account', async ({ page }) => {
	const run = uniqueRun();
	const parent = await newParent(`Katrin ${run}`);
	const me = await api<{ id: string }>('GET', '/accounts/me', undefined, parent.token);
	const { id: student } = await api<{ id: string }>(
		'POST',
		'/students',
		{ name: 'Emil', gender: 'male', year: 7 },
		parent.token
	);
	await logIn(page, e2eAdmin.email, e2eAdmin.password);
	await page.goto(`/admin/accounts/${me.id}`);
	await page.getByRole('button', { name: 'Delete' }).click();
	const dialog = page.getByRole('alertdialog');
	await dialog.getByRole('checkbox', { name: 'Emil' }).check();
	await api('DELETE', `/students/${student}`, undefined, parent.token);
	await dialog.getByRole('button', { name: 'Delete account' }).click();
	await expect(page.getByText('Nothing was deleted')).toBeVisible();
	await expect(dialog).toBeHidden();
	await page.getByRole('button', { name: 'Delete' }).click();
	await expect(dialog).toBeVisible();
	await expect(dialog.getByRole('checkbox')).toHaveCount(0);
});

test('admins delete tutors, but not themselves', async ({ page }) => {
	const run = uniqueRun();
	const tutor = await newMember(`Jonas ${run}`);
	const { id } = await api<{ id: string }>('GET', '/accounts/me', undefined, tutor.token);
	await logIn(page, e2eAdmin.email, e2eAdmin.password);
	await page.goto(`/admin/tutors/${id}`);
	await page.getByRole('button', { name: 'Delete' }).click();
	const dialog = page.getByRole('alertdialog');
	await expect(dialog.getByText(/offers, partnerships and reports/)).toBeVisible();
	await dialog.getByRole('button', { name: 'Delete account' }).click();
	await expect(page).toHaveURL('/admin/tutors');

	const me = await api<{ id: string }>('GET', '/accounts/me', undefined, await adminToken());
	await page.goto(`/admin/accounts/${me.id}`);
	await expect(page.getByRole('link', { name: 'Edit' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Delete' })).toHaveCount(0);
	const answer = await page.request.post(`/admin/accounts/${me.id}?/delete`, {
		form: {},
		headers: { origin: new URL(page.url()).origin }
	});
	expect(answer.status()).toBe(403);
	await page.reload();
	await expect(page.getByRole('link', { name: 'Edit' })).toBeVisible();
});
