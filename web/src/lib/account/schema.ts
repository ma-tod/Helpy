import { z } from 'zod';
import { email, gender, message, name, parsePrice, tos, year } from '#lib/fields.js';
import {
	ADMIN_NOTES_MAX,
	APPLICATION_MAX,
	BIO_MAX,
	PASSWORD_MIN,
	SCHOOL_INFO_MAX,
	YEARS,
	type FieldError
} from '#lib/forms.js';

export const loginSchema = z.object({
	email: z.string().trim().min(1, message('required')),
	password: z.string().min(1, message('required'))
});

export const tosSchema = z.object({ tos });

export const REGISTER_ROLES = ['member', 'user', 'teacher'] as const;

export interface RegisterOptions {
	allowTeacher: boolean;
	allowPrice: boolean;
}

/** Registration form; which fields count depends on the account type and the school's settings. */
export function registerSchema({ allowTeacher, allowPrice }: RegisterOptions) {
	return z
		.object({
			privileges: z.enum(REGISTER_ROLES, message('required')),
			name,
			gender,
			email,
			password: z.string().min(PASSWORD_MIN, message('password_short')),
			public_bio: z.string().trim().max(BIO_MAX, message('too_long')),
			// Tutors only; ignored for other roles.
			application: z.string().trim(),
			year,
			// Kept as text, so "10,50" works and comes back as typed.
			price: z.string().trim(),
			subjects: z.array(z.string()),
			tos
		})
		.superRefine(
			(data, ctx) => {
				const issue = (path: string, key: FieldError) =>
					ctx.addIssue({ code: 'custom', path: [path], message: key });
				// Only possible if the school turned teachers off while the form was open.
				if (data.privileges === 'teacher' && !allowTeacher) issue('privileges', 'required');
				if (data.privileges !== 'member') return;
				if (data.application.length > APPLICATION_MAX) issue('application', 'too_long');
				if (data.year === undefined || !YEARS.includes(data.year)) issue('year', 'required');
				if (allowPrice && parsePrice(data.price) === null) issue('price', 'price_invalid');
			},
			// Also run when other fields already failed, so every problem is shown at once.
			{ when: () => true }
		);
}

export type RegisterData = z.output<ReturnType<typeof registerSchema>>;

export interface ProfileOptions {
	isTutor: boolean;
	allowPrice: boolean;
}

/** Own details on the profile page; fields the account type doesn't have are ignored. */
export function profileSchema({ isTutor, allowPrice }: ProfileOptions) {
	return z
		.object({
			name,
			gender,
			public_bio: z.string().trim().max(BIO_MAX, message('too_long')),
			// Not shown to admins (they are the school); the page then just sends it back unchanged.
			admin_info: z.string().trim().max(SCHOOL_INFO_MAX, message('too_long')),
			// Tutors only.
			year,
			price: z.string().trim(),
			// Tutors and teachers.
			subjects: z.array(z.string())
		})
		.superRefine(
			(data, ctx) => {
				const issue = (path: string, key: FieldError) =>
					ctx.addIssue({ code: 'custom', path: [path], message: key });
				if (!isTutor) return;
				if (data.year === undefined || !YEARS.includes(data.year)) issue('year', 'required');
				if (allowPrice && parsePrice(data.price) === null) issue('price', 'price_invalid');
			},
			// Also run when other fields already failed, so every problem is shown at once.
			{ when: () => true }
		);
}

/** The admins' own notes on an account; empty clears them. */
export const adminNotesSchema = z.object({
	admin_notes: z.string().trim().max(ADMIN_NOTES_MAX, message('too_long'))
});

export const passwordSchema = z.object({
	old_password: z.string().min(1, message('required')),
	new_password: z.string().min(PASSWORD_MIN, message('password_short'))
});
