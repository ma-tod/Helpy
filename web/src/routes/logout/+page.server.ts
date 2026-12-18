import { redirect } from '@sveltejs/kit';
import { clearSession } from '#lib/server/auth/session.js';
import type { Actions, PageServerLoad } from './$types';

// Nothing to show; logging out is a POST (the app frame's button, the terms page).
export const load: PageServerLoad = () => redirect(303, '/');

export const actions: Actions = {
	/** Tokens simply expire; the API keeps no session to end. */
	default: ({ cookies }) => {
		clearSession(cookies);
		redirect(303, '/login');
	}
};
