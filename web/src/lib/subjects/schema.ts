import { z } from 'zod';
import { message } from '#lib/fields.js';

export const SUBJECT_LABEL_MAX = 100;

/** Adding a subject (empty `id`) or renaming one. */
export const subjectSchema = z.object({
	id: z.string(),
	label: z.string().trim().min(1, message('required')).max(SUBJECT_LABEL_MAX, message('invalid'))
});
