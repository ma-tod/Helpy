import { parsePrice } from '#lib/fields.js';
import type { Gender } from '#lib/forms.js';
import { priceText } from '#lib/offers/offer-form.js';
import { apiYear, EXTERNAL } from '#lib/years.js';
import type { Account } from '#lib/server/api/client.js';
import type { ProfileData } from './schema';

/**
 * What can be edited on an account: tutors have year, price (if the school allows it) and subjects, teachers only
 * subjects.
 */
export interface ProfileOptions {
	isTutor: boolean;
	allowPrice: boolean;
	/** The subjects to pick from; null if the account type has none. */
	subjects: { id: string; label: string }[] | null;
}

/** The profile form filled with the account's values. */
export function profileData(account: Account): ProfileData {
	return {
		name: account.name,
		gender: account.gender,
		public_bio: account.public_bio,
		admin_info: account.admin_info ?? '',
		// A tutor without a year is from outside the school; other accounts have none.
		year: account.privileges === 'member' ? (account.year ?? EXTERNAL) : undefined,
		price: priceText(account.price),
		subjects: account.subjects ?? []
	};
}

/** The validated form as the API's PATCH takes it, without `admin_info` (only its owner changes that). */
export function toProfileBody(
	data: ProfileData,
	account: Account,
	{ isTutor, allowPrice, subjects: pickable }: ProfileOptions
) {
	// Subjects the school turned off have no checkbox and the API refuses them. So the list is only sent when
	// the ticks changed; otherwise saving e.g. the name would drop them.
	const ticked = new Set(data.subjects);
	const before = new Set(account.subjects);
	const subjectsChanged = pickable?.some((s) => ticked.has(s.id) !== before.has(s.id)) ?? false;
	return {
		name: data.name,
		// The schema only lets known genders through.
		gender: data.gender as Gender,
		public_bio: data.public_bio,
		...(isTutor ? { year: apiYear(data.year) } : {}),
		// 0 is the API's "no price", so an emptied field clears it.
		...(allowPrice ? { price: parsePrice(data.price) ?? 0 } : {}),
		...(subjectsChanged ? { subjects: data.subjects } : {})
	};
}
