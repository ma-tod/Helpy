import { error } from '@sveltejs/kit';
import { fail, message, setError, superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import type { Gender } from '#lib/forms.js';
import { passwordSchema, profileSchema } from '#lib/account/schema.js';
import { parsePrice } from '#lib/fields.js';
import { priceText } from '#lib/offers/offer-form.js';
import { createApi, type Account } from '#lib/server/api/client.js';
import { loadAll, pickableSubjects } from '#lib/server/api/load.js';
import type { Actions, PageServerLoad } from './$types';

const password = zod4(passwordSchema);

/** What this account type can edit: tutors year, price (if the school allows it) and subjects; teachers subjects. */
async function loadOptions(fetch: typeof globalThis.fetch, account: Account) {
	const isTutor = account.privileges === 'member';
	if (!isTutor && account.privileges !== 'teacher') {
		return { isTutor, allowPrice: false, subjects: null };
	}
	const api = createApi(fetch);
	const [settings, subjects] = await loadAll('profile options', [
		api.GET('/api/v1/settings/public'),
		api.GET('/api/v1/subjects')
	]);
	return {
		isTutor,
		allowPrice: isTutor && settings.allow_member_price,
		subjects: pickableSubjects(subjects)
	};
}

export const load: PageServerLoad = async ({ fetch, locals }) => {
	// Loaded fresh by hooks.server.ts on every request.
	const account = locals.account!;
	const options = await loadOptions(fetch, account);
	return {
		options,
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
				admin_info: account.admin_info ?? '',
				year: account.year ?? undefined,
				price: priceText(account.price),
				subjects: account.subjects ?? []
			},
			zod4(profileSchema(options)),
			{ id: 'profile', errors: false }
		),
		passwordForm: await superValidate(password, { id: 'password' })
	};
};

export const actions: Actions = {
	profile: async ({ request, fetch, locals }) => {
		const account = locals.account!;
		const { isTutor, allowPrice, subjects: pickable } = await loadOptions(fetch, account);
		const form = await superValidate(request, zod4(profileSchema({ isTutor, allowPrice })), {
			id: 'profile'
		});
		if (!form.valid) return fail(400, { profileForm: form });

		const { name, gender, public_bio, admin_info, year, price, subjects } = form.data;
		const isAdmin = account.privileges === 'admin';
		// Subjects the school turned off have no checkbox and the API refuses them. So the list is only sent when
		// the ticks changed; otherwise saving e.g. the name would drop them.
		const ticked = new Set(subjects);
		const before = new Set(account.subjects);
		const subjectsChanged = pickable?.some((s) => ticked.has(s.id) !== before.has(s.id)) ?? false;
		const { data, response } = await createApi(fetch, locals.token).PATCH('/api/v1/accounts/me', {
			// The schema only lets known genders through. Admins are the school: no field, nothing to send.
			body: {
				name,
				gender: gender as Gender,
				public_bio,
				...(isAdmin ? {} : { admin_info }),
				...(isTutor ? { year } : {}),
				// 0 is the API's "no price", so an emptied field clears it.
				...(allowPrice ? { price: parsePrice(price) ?? 0 } : {}),
				...(subjectsChanged ? { subjects } : {})
			}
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
