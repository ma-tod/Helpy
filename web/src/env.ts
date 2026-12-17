import { defineEnvVars } from '@sveltejs/kit/env';

export const variables = defineEnvVars({
	API_URL: {
		description: 'Base URL of the Helpy API, without /api/v1.',
		schema: (value) => new URL(value || 'http://127.0.0.1:8000').origin
	}
});
