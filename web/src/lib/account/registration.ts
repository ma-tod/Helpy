import type { Gender } from '#lib/forms.js';
import { parsePrice } from '#lib/fields.js';
import { type RegisterData, type RegisterOptions } from '#lib/account/schema.js';
import type { RegisterBody } from '#lib/server/api/client.js';

/** Builds the API payload for the chosen account type from the validated registration form. */
export function toRegisterBody(data: RegisterData, options: RegisterOptions): RegisterBody {
	const base = {
		name: data.name,
		email: data.email,
		password: data.password,
		gender: data.gender as Gender,
		public_bio: data.public_bio,
		tos_agreed: true as const
	};
	if (data.privileges === 'member') {
		// 0 is also the API's default, i.e. no price.
		return {
			...base,
			privileges: 'member',
			year: data.year as number,
			subjects: data.subjects,
			application: data.application,
			price: options.allowPrice ? (parsePrice(data.price) ?? 0) : 0
		};
	}
	if (data.privileges === 'teacher') {
		return { ...base, privileges: 'teacher', subjects: data.subjects };
	}
	return { ...base, privileges: 'user' };
}
