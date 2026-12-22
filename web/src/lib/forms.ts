import { m } from '#lib/paraglide/messages.js';

/** Problems found in a form field (the messages of the Zod schemas in `schemas.ts`); shown below the field. */
export type FieldError =
	| 'required'
	| 'year_not_allowed'
	| 'email_invalid'
	| 'email_taken'
	| 'password_short'
	| 'password_wrong'
	| 'password_mismatch'
	| 'too_long'
	| 'legal_too_long'
	| 'subject_twice'
	| 'subject_exists'
	| 'subject_exists_off'
	| 'domain_invalid'
	| 'lesson_minutes'
	| 'year_range'
	| 'reminder_interval'
	| 'price_invalid'
	| 'tos_required'
	| 'invalid';

export const fieldErrors: Record<FieldError, () => string> = {
	required: m.error_required,
	year_not_allowed: m.error_year_not_allowed,
	email_invalid: m.error_email_invalid,
	email_taken: m.error_email_taken,
	password_short: m.error_password_short,
	password_wrong: m.error_password_wrong,
	password_mismatch: m.error_password_mismatch,
	too_long: m.error_too_long,
	legal_too_long: m.error_legal_too_long,
	subject_twice: m.error_subject_twice,
	subject_exists: m.error_subject_exists,
	subject_exists_off: m.error_subject_exists_off,
	domain_invalid: m.error_domain_invalid,
	lesson_minutes: m.error_lesson_minutes,
	year_range: m.error_year_range,
	reminder_interval: m.error_reminder_interval,
	price_invalid: m.error_price_invalid,
	tos_required: m.error_tos_required,
	invalid: m.error_invalid
};

/** Text for a field's first error from Superforms (`$errors.field`), or null if there is none. */
export function errorText(errors: string[] | undefined): string | null {
	const key = errors?.[0];
	if (!key) return null;
	return (key in fieldErrors ? fieldErrors[key as FieldError] : fieldErrors.invalid)();
}

export const PASSWORD_MIN = 8;
export const BIO_MAX = 300;
/** What a tutor tells the school when registering (optional). */
export const APPLICATION_MAX = 1000;
/** What an account holder tells the school on the profile page (only they and the admins see it). */
export const SCHOOL_INFO_MAX = 300;
/** The admins' own notes on an account. */
export const ADMIN_NOTES_MAX = 300;
/** Public info text of a request. */
export const INFO_MAX = 300;
/** The admin's text for the tutor, mailed with a new partnership (`member_message`). */
export const MEMBER_MESSAGE_MAX = 2000;
/** Hours per week a form offers for one subject (whole hours; the API also takes fractions). */
export const HOURS_MIN = 1;
export const HOURS_MAX = 10;

export const GENDERS = ['female', 'male', 'diverse'] as const;
export type Gender = (typeof GENDERS)[number];

export const genderLabels: Record<Gender, () => string> = {
	female: m.gender_female,
	male: m.gender_male,
	diverse: m.gender_diverse
};

/** Account types someone can register as. */
export type RegisterRole = 'member' | 'user' | 'teacher';
