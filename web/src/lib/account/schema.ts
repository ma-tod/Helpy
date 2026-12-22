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

export const emailSchema = z.object({ email });

/** A new password with the token from the mailed link. */
export const resetPasswordSchema = z
	.object({
		token: z.string(),
		password: z.string().min(PASSWORD_MIN, message('password_short')),
		password_repeat: z.string()
	})
	.refine((form) => form.password === form.password_repeat, {
		path: ['password_repeat'],
		...message('password_mismatch')
	});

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
				checkTutor(data, allowPrice, ctx);
			},
			// Also run when other fields already failed, so every problem is shown at once.
			{ when: () => true }
		);
}

export type RegisterData = z.output<ReturnType<typeof registerSchema>>;

/** A tutor needs a school year and, if the school allows prices, a valid one (or none). */
function checkTutor(
	data: { year?: number; price: string },
	allowPrice: boolean,
	ctx: z.RefinementCtx
) {
	const issue = (path: string, key: FieldError) =>
		ctx.addIssue({ code: 'custom', path: [path], message: key });
	if (data.year === undefined || !YEARS.includes(data.year)) issue('year', 'required');
	if (allowPrice && parsePrice(data.price) === null) issue('price', 'price_invalid');
}

/** Own details on the profile page; fields the account type doesn't have are ignored. */
export function profileSchema({ isTutor, allowPrice }: { isTutor: boolean; allowPrice: boolean }) {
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
				if (isTutor) checkTutor(data, allowPrice, ctx);
			},
			// Also run when other fields already failed, so every problem is shown at once.
			{ when: () => true }
		);
}

/** The admin's form to edit an account: the same details plus the admins' notes. */
export const editAccountSchema = (options: { isTutor: boolean; allowPrice: boolean }) =>
	profileSchema(options).safeExtend({
		// Empty clears them.
		admin_notes: z.string().trim().max(ADMIN_NOTES_MAX, message('too_long'))
	});

export type ProfileData = z.output<ReturnType<typeof profileSchema>>;

const CREATE_ROLES = ['user', 'member', 'teacher', 'admin'] as const;
export type CreateRole = (typeof CREATE_ROLES)[number];

/** An account made by an admin: any type, approved right away; the person accepts the terms on the first login. */
export function createAccountSchema({ allowPrice }: { allowPrice: boolean }) {
	return z
		.object({
			privileges: z.enum(CREATE_ROLES, message('required')),
			name,
			gender,
			email,
			password: z.string().min(PASSWORD_MIN, message('password_short')),
			public_bio: z.string().trim().max(BIO_MAX, message('too_long')),
			// Tutors only.
			year,
			price: z.string().trim(),
			// Tutors and teachers.
			subjects: z.array(z.string())
		})
		.superRefine(
			(data, ctx) => {
				if (data.privileges === 'member') checkTutor(data, allowPrice, ctx);
			},
			// Also run when other fields already failed, so every problem is shown at once.
			{ when: () => true }
		);
}

export type CreateAccountData = z.output<ReturnType<typeof createAccountSchema>>;

export const passwordSchema = z.object({
	old_password: z.string().min(1, message('required')),
	new_password: z.string().min(PASSWORD_MIN, message('password_short'))
});
