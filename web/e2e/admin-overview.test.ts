import { e2eAdmin } from '../playwright.config';
import { api } from './api';
import { logIn, newParent, subjectId } from './helpers';
import { expect, test } from './test';

// Other tests add data at the same time: only check what this test made sure of.
test('admin sees what waits and the last months', async ({ page }) => {
	const parent = await newParent();
	const { id: student_id } = await api<{ id: string }>(
		'POST',
		'/students',
		{ name: 'Lina Vogel', gender: 'female', year: 6 },
		parent.token
	);
	// A new request is hidden until the school publishes it.
	await api(
		'POST',
		'/requests',
		{ student_id, subjects: [{ subject_id: await subjectId('Maths'), hours: 1 }] },
		parent.token
	);

	await logIn(page, e2eAdmin.email, e2eAdmin.password);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Hi, Default');
	const tasks = page.getByRole('region', { name: 'Waiting for you' });
	await expect(tasks.getByRole('link', { name: /Requests? to check/ })).toBeVisible();

	const chart = page.getByRole('figure').filter({ hasText: 'Requests and offers' });
	// The numbers are in a table only screen readers see.
	const thisMonth = chart.getByRole('row').last();
	const requests = Number(await thisMonth.getByRole('cell').first().textContent());
	expect(requests).toBeGreaterThan(0);

	await tasks.getByRole('link', { name: /Requests? to check/ }).click();
	await expect(page).toHaveURL(/\/admin\/requests\?status=hidden$/);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Requests');

	await page.goBack();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Hi, Default');
	// Hovering a month shows its numbers.
	await chart
		.locator('svg')
		.last()
		.hover({ position: { x: 300, y: 80 } });
	await page.setViewportSize({ width: 390, height: 844 });
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});
