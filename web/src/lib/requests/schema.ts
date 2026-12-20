import { z } from 'zod';
import { checkSubjectRows, hoursList, message } from '#lib/fields.js';
import { INFO_MAX } from '#lib/forms.js';

/**
 * Asking for tutoring. Subjects and their hours come as two lists of the same length (one entry per row of
 * the form).
 */
const requestFields = {
	subject_ids: z.array(z.string()).min(1, message('required')),
	hours: hoursList,
	public_info: z.string().trim().max(INFO_MAX, message('too_long'))
};

export const requestSchema = z
	.object({ student_id: z.string().min(1, message('required')), ...requestFields })
	.superRefine(checkSubjectRows, { when: () => true });

/** Editing: the student stays as it is. */
export const requestEditSchema = z
	.object(requestFields)
	.superRefine(checkSubjectRows, { when: () => true });

export type RequestData = z.output<typeof requestSchema>;
export type RequestEditData = z.output<typeof requestEditSchema>;
