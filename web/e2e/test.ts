import { expect, test as base } from '@playwright/test';

/**
 * Like Playwright's `test`, but loading a page also waits until it reacts to clicks and typing: the server sends it
 * ready to look at, and whatever a test does before the JavaScript has taken over gets lost. The root layout sets
 * the marker. Tests without JavaScript make their own page from `browser`, which doesn't wait.
 */
export const test = base.extend({
	page: async ({ page }, use) => {
		const ready = () => page.locator('html[data-hydrated]').waitFor({ state: 'attached' });
		const goto = page.goto.bind(page);
		const reload = page.reload.bind(page);
		page.goto = async (...args) => {
			const response = await goto(...args);
			await ready();
			return response;
		};
		page.reload = async (...args) => {
			const response = await reload(...args);
			await ready();
			return response;
		};
		await use(page);
	}
});

export { expect };
