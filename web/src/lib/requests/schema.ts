import { z } from 'zod';
import { hoursList, message } from '#lib/fields.js';
import { INFO_MAX, type FieldError } from '#lib/forms.js';

/**
 * Asking for tutoring. Subjects and their hours come as two lists of the same length (one entry per row of
 * the form).
 */
const requestFields = {
	subject_ids: z.array(z.string()).min(1, message('required')),
	hours: hoursList,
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
