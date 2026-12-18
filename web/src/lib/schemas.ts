import { z } from 'zod';
import { BIO_MAX, GENDERS, PASSWORD_MIN, YEARS, type FieldError, type Gender } from '#lib/forms.js';

// Form schemas for Superforms. Every message is a `FieldError` key, translated in the page.

const message = (key: FieldError) => ({ error: key });

// Checked after trimming (`z.email().trim()` would check first and refuse a trailing space).
const email = z
	.string()
	.trim()
	.min(1, { ...message('required'), abort: true })
	.check(z.email(message('email_invalid')));

const tos = z.boolean().refine((agreed) => agreed, message('tos_required'));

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

/** Accepts "10", "10.5" and the German "10,50"; empty means no price (0). `null` if invalid. */
export function parsePrice(value: string): number | null {
	if (!value) return 0;
	const price = Number(value.replace(',', '.'));
	return Number.isFinite(price) && price >= 0 ? price : null;
}

/** Registration form; which fields count depends on the account type and the school's settings. */
export function registerSchema({ allowTeacher, allowPrice }: RegisterOptions) {
	return z
		.object({
			privileges: z.enum(REGISTER_ROLES, message('required')),
			name: z.string().trim().min(1, message('required')),
			gender: z.string().refine((g) => GENDERS.includes(g as Gender), message('required')),
			email,
			password: z.string().min(PASSWORD_MIN, message('password_short')),
			public_bio: z.string().trim().max(BIO_MAX, message('bio_too_long')),
			year: z.number(message('required')).int(message('required')).optional(),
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
				if (data.year === undefined || !YEARS.includes(data.year)) issue('year', 'required');
				if (allowPrice && parsePrice(data.price) === null) issue('price', 'price_invalid');
			},
			// Also run when other fields already failed, so every problem is shown at once.
			{ when: () => true }
		);
}

export type RegisterData = z.output<ReturnType<typeof registerSchema>>;
