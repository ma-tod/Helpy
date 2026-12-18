import { error } from '@sveltejs/kit';
import { fail, message, setError, superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import type { Gender } from '#lib/forms.js';
import { passwordSchema, profileSchema } from '#lib/account/schema.js';
import { createApi } from '#lib/server/api/client.js';
import type { Actions, PageServerLoad } from './$types';

const profile = zod4(profileSchema);
const password = zod4(passwordSchema);

export const load: PageServerLoad = async ({ locals }) => {
	// Loaded fresh by hooks.server.ts on every request.
	const account = locals.account!;
	return {
		account: {
			name: account.name,
			privileges: account.privileges,
			approved: account.approval_status === 'approved',
			email: account.email ?? '',
			createdAt: account.created_at,
			lastOnline: account.last_online ?? null
		},
		profileForm: await superValidate(
			{
				name: account.name,
				gender: account.gender,
				public_bio: account.public_bio,
				admin_info: account.admin_info ?? ''
			},
			profile,
			{ id: 'profile', errors: false }
		),
		passwordForm: await superValidate(password, { id: 'password' })
	};
};

export const actions: Actions = {
	profile: async ({ request, fetch, locals }) => {
		const form = await superValidate(request, profile, { id: 'profile' });
		if (!form.valid) return fail(400, { profileForm: form });

		const { name, gender, public_bio, admin_info } = form.data;
		const isAdmin = locals.account!.privileges === 'admin';
		const { data, response } = await createApi(fetch, locals.token).PATCH('/api/v1/accounts/me', {
			// The schema only lets known genders through. Admins are the school: no field, nothing to send.
			body: { name, gender: gender as Gender, public_bio, ...(isAdmin ? {} : { admin_info }) }
		});
		if (!data) error(502, `API answered ${response.status} when saving the profile`);
		return message(form, 'saved');
	},

	password: async ({ request, fetch, locals }) => {
		const form = await superValidate(request, password, { id: 'password' });
		// Never send passwords back to the browser.
		const clear = () => {
			form.data.old_password = '';
			form.data.new_password = '';
		};
		if (!form.valid) {
			clear();
			return fail(400, { passwordForm: form });
		}

		const { response } = await createApi(fetch, locals.token).POST('/api/v1/accounts/me/password', {
			body: form.data
		});
		clear();
		if (response.status === 403) {
			return setError(form, 'old_password', 'password_wrong', { status: 400 });
		}
		if (!response.ok) error(502, `API answered ${response.status} when changing the password`);
		return message(form, 'saved');
	}
};
