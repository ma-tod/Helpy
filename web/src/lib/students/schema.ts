import { z } from 'zod';
import { gender, message, name, requiredYear } from '#lib/fields.js';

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
