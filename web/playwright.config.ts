import { defineConfig, devices } from '@playwright/test';

/**
 * Browser tests against the real website and API. Both are started here, the API on its own
 * database (`helpy_e2e`), so local data stays untouched. Needs a running MongoDB, reached via
 * `DATABASE_URL` from the root `.env`, and Python with the API installed
 * (`PYTHON`, default `python`).
 */
const API = 'http://127.0.0.1:8100';
const WEB = 'http://localhost:4173';

export const e2eAdmin = { email: 'admin@e2e.example.com', password: 'e2e-admin-password' };

export default defineConfig({
	testDir: 'e2e',
	globalSetup: './e2e/global-setup.ts',
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 1 : 0,
	reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
	use: { baseURL: WEB, locale: 'en-US', trace: 'retain-on-failure' },
	projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
	webServer: [
		{
			command: `"${process.env.PYTHON ?? 'python'}" -m uvicorn app.main:app --port 8100`,
			cwd: '../api',
			url: `${API}/docs`,
			env: {
				DATABASE_NAME: 'helpy_e2e',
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
