import { z } from 'zod';
import { GENDERS, HOURS_MAX, HOURS_MIN, type FieldError, type Gender } from '#lib/forms.js';

// Building blocks of the form schemas (Superforms + Zod, one `schema.ts` per area). Every message is a
// `FieldError` key, translated in the page.

export const message = (key: FieldError) => ({ error: key });

// Checked after trimming (`z.email().trim()` would check first and refuse a trailing space).
export const email = z
	.string()
	.trim()
	.min(1, message('required'))
	// Not with `abort` on the check above: that would also skip the form's own rules (e.g. a tutor's year).
	.refine((value) => !value || z.email().safeParse(value).success, message('email_invalid'));

export const tos = z.boolean().refine((agreed) => agreed, message('tos_required'));

export const name = z.string().trim().min(1, message('required')).max(255, message('invalid'));

// A string, not an enum: an enum would preselect its first value.
export const gender = z.string().refine((g) => GENDERS.includes(g as Gender), message('required'));

/**
 * Optional in the schema so an empty select stays empty; `requiredYear` checks it. Whether the school allows the
 * year is up to the API (`min_year`/`max_year` can change while a form is open).
 */
export const year = z.number(message('required')).int(message('required')).optional();
/** A student's year; `EXTERNAL` (0) is for tutors only. */
export const requiredYear = year.refine((y) => y !== undefined && y >= 1, message('required'));

/** Whole hours per subject, one entry per row of a form. */
export const hoursList = z.array(
	z
		.number(message('invalid'))
		.int(message('invalid'))
		.min(HOURS_MIN, message('invalid'))
		.max(HOURS_MAX, message('invalid'))
);

/** Accepts "10", "10.5" and the German "10,50"; empty means no price (0). `null` if invalid. */
export function parsePrice(value: string): number | null {
	if (!value) return 0;
	const price = Number(value.replace(',', '.'));
	return Number.isFinite(price) && price >= 0 ? price : null;
}

/** Parallel lists: one hours value per subject, every subject picked and only once. */
export function checkSubjectRows(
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
