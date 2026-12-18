import { z } from 'zod';
import {
	APPLICATION_MAX,
	BIO_MAX,
	GENDERS,
	HOURS_MAX,
	HOURS_MIN,
	INFO_MAX,
	PASSWORD_MIN,
	SCHOOL_INFO_MAX,
	YEARS,
	type FieldError,
	type Gender
} from '#lib/forms.js';

// Form schemas for Superforms. Every message is a `FieldError` key, translated in the page.

const message = (key: FieldError) => ({ error: key });

// Checked after trimming (`z.email().trim()` would check first and refuse a trailing space).
const email = z
	.string()
	.trim()
	.min(1, { ...message('required'), abort: true })
	.check(z.email(message('email_invalid')));

const tos = z.boolean().refine((agreed) => agreed, message('tos_required'));

const name = z.string().trim().min(1, message('required')).max(255, message('invalid'));

// A string, not an enum: an enum would preselect its first value.
const gender = z.string().refine((g) => GENDERS.includes(g as Gender), message('required'));

/** Optional in the schema so an empty select stays empty; `requiredYear` checks it. */
const year = z.number(message('required')).int(message('required')).optional();
const requiredYear = year.refine((y) => y !== undefined && YEARS.includes(y), message('required'));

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

/** Adding (empty `id`) or editing a student. `link_to_me` only counts for teachers, and only when adding. */
export const studentSchema = z.object({
	id: z.string(),
	name,
	gender,
	year: requiredYear,
	email: z
		.string()
		.trim()
		.refine((value) => !value || z.email().safeParse(value).success, message('email_invalid')),
	link_to_me: z.boolean()
});

export type StudentData = z.output<typeof studentSchema>;

/**
 * Asking for tutoring. Subjects and their hours come as two lists of the same length (one entry per row of
 * the form).
 */
const requestFields = {
	subject_ids: z.array(z.string()).min(1, message('required')),
	hours: z.array(
		z
			.number(message('invalid'))
			.int(message('invalid'))
			.min(HOURS_MIN, message('invalid'))
			.max(HOURS_MAX, message('invalid'))
	),
	public_info: z.string().trim().max(INFO_MAX, message('too_long'))
};

/** Parallel lists: one hours value per subject, every subject picked and only once. */
function checkSubjects(
	{ subject_ids, hours }: { subject_ids: string[]; hours: number[] },
	ctx: z.RefinementCtx
) {
	if (hours.length !== subject_ids.length) {
		ctx.addIssue({ code: 'custom', path: ['hours'], message: 'invalid' });
	}
	subject_ids.forEach((id, i) => {
		const problem: FieldError | null = !id
			? 'required'
			: subject_ids.indexOf(id) < i
				? 'subject_twice'
				: null;
		if (problem) ctx.addIssue({ code: 'custom', path: ['subject_ids', i], message: problem });
	});
}

export const requestSchema = z
	.object({ student_id: z.string().min(1, message('required')), ...requestFields })
	.superRefine(checkSubjects, { when: () => true });

/** Editing: the student stays as it is. */
export const requestEditSchema = z
	.object(requestFields)
	.superRefine(checkSubjects, { when: () => true });

export type RequestData = z.output<typeof requestSchema>;
export type RequestEditData = z.output<typeof requestEditSchema>;

export const endPartnershipSchema = z.object({
	end_reason: z.string().trim().min(1, message('required')).max(INFO_MAX, message('too_long'))
});

/** Own details on the profile page; year, subjects and price of tutors come with their screens. */
export const profileSchema = z.object({
	name,
	gender,
	public_bio: z.string().trim().max(BIO_MAX, message('too_long')),
	// Not shown to admins (they are the school); the page then just sends it back unchanged.
	admin_info: z.string().trim().max(SCHOOL_INFO_MAX, message('too_long'))
});

export const passwordSchema = z.object({
	old_password: z.string().min(1, message('required')),
	new_password: z.string().min(PASSWORD_MIN, message('password_short'))
});

export const offerSchema = z.object({
	row_ids: z.array(z.string()),
	subject_ids: z.array(z.string()).min(1, message('required')),
	hours: z.array(
		z
			.number(message('invalid'))
			.int(message('invalid'))
			.min(HOURS_MIN, message('invalid'))
			.max(HOURS_MAX, message('invalid'))
	),
	price: z
		.string()
		.trim()
		.refine((value) => parsePrice(value) !== null, message('price_invalid')),
	additional_info: z.string().trim().max(INFO_MAX, message('too_long'))
});

export type OfferData = z.output<typeof offerSchema>;
