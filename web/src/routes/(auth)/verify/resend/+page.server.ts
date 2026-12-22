import { superValidate } from 'sveltekit-superforms';
import { askForLink, emailForm } from '#lib/account/mail-links.server.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async () => ({ form: await superValidate(emailForm) });

export const actions: Actions = {
	// Also the target of "send again" after registering.
	default: async ({ request, fetch }) =>
		askForLink(request, fetch, '/api/v1/accounts/verify/resend')
};
