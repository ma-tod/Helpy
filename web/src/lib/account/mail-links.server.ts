import { error, fail } from '@sveltejs/kit';
import { message, setError, superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import { emailSchema } from '#lib/account/schema.js';
import { createApi } from '#lib/server/api/client.js';

export const emailForm = zod4(emailSchema);

/**
 * Asks the API to mail a link (a new confirmation link, or one to set a new password). The API answers the same
 * whether the address has an account or not, so the page always says "check your inbox".
 */
export async function askForLink(
	request: Request,
	fetch: typeof globalThis.fetch,
	path: '/api/v1/accounts/verify/resend' | '/api/v1/accounts/password-reset'
) {
	const form = await superValidate(request, emailForm);
	if (!form.valid) return fail(400, { form });

	const { response } = await createApi(fetch).POST(path, { body: { email: form.data.email } });
	if (response.status === 422) return setError(form, 'email', 'email_invalid');
	if (response.status === 429) return message(form, 'too_many', { status: 429 });
	if (response.status !== 202) error(502, `API answered ${response.status} on ${path}`);
	return message(form, 'sent');
}
