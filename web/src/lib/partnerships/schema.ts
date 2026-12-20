import { z } from 'zod';
import { checkSubjectRows, gender, hoursList, message, name, requiredYear } from '#lib/fields.js';
import { INFO_MAX } from '#lib/forms.js';

export const endPartnershipSchema = z.object({
	end_reason: z.string().trim().min(1, message('required')).max(INFO_MAX, message('too_long'))
});

/** Changing what is taught in a running partnership. */
export const partnershipSubjectsSchema = z
	.object({ subject_ids: z.array(z.string()).min(1, message('required')), hours: hoursList })
	.superRefine(checkSubjectRows, { when: () => true });

/** Reporting tutoring that already happens: the student, subjects + hours (parallel lists) and a free text. */
export const reportSchema = z
	.object({
		student_name: name,
		student_gender: gender,
		student_year: requiredYear,
		student_email: z
			.string()
			.trim()
			.refine((value) => !value || z.email().safeParse(value).success, message('email_invalid')),
		subject_ids: z.array(z.string()).min(1, message('required')),
		hours: hoursList,
		info: z.string().trim().max(INFO_MAX, message('too_long'))
	})
	.superRefine(checkSubjectRows, { when: () => true });

export type ReportData = z.output<typeof reportSchema>;
