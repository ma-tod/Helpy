import { defineConfig, devices } from '@playwright/test';

/**
 * Browser tests against the real website and API. Both are started here, the API on its own
 * database (`helpy_e2e`, emptied before every run), so local data stays untouched. Needs a running MongoDB, reached via
 * `DATABASE_URL` from the root `.env`, and Python with the API installed
 * (`PYTHON`, default `python`).
 */
const API = 'http://127.0.0.1:8100';
const WEB = 'http://localhost:4173';
const PYTHON = `"${process.env.PYTHON ?? 'python'}"`;

export const e2eAdmin = { email: 'admin@e2e.example.com', password: 'e2e-admin-password' };

export default defineConfig({
	testDir: 'e2e',
	globalSetup: './e2e/global-setup.ts',
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 1 : 0,
	reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
	use: { baseURL: WEB, locale: 'en-US', trace: 'retain-on-failure' },
	projects: [
		{ name: 'chromium', use: { ...devices['Desktop Chrome'] }, testIgnore: 'new-terms.test.ts' },
		// New terms make every account agree again, so this runs once all others are done.
		{
			name: 'new-terms',
			use: { ...devices['Desktop Chrome'] },
			testMatch: 'new-terms.test.ts',
			dependencies: ['chromium']
		}
	],
	webServer: [
		{
			// Emptied first: the admin pages load whole lists, so leftovers of many runs make the tests time out.
			command: `${PYTHON} ../web/e2e/reset_db.py && ${PYTHON} -m uvicorn app.main:app --port 8100`,
			cwd: '../api',
			url: `${API}/docs`,
			env: {
				DATABASE_NAME: 'helpy_e2e',
				// The tests make hundreds of accounts from one IP; a local .env with limits on mustn't stop them.
				RATE_LIMIT_ENABLED: 'False',
				DEFAULT_ADMIN_EMAIL: e2eAdmin.email,
				DEFAULT_ADMIN_PASSWORD: e2eAdmin.password
			},
			reuseExistingServer: false
		},
		{
			command: 'pnpm build && node build',
			url: WEB,
			env: { API_URL: API, PORT: '4173', ORIGIN: WEB },
			reuseExistingServer: false,
			timeout: 180_000
		}
	]
});

export { API };
