import { z } from 'zod';
import { checkSubjectRows, gender, hoursList, message, name, requiredYear } from '#lib/fields.js';
import { ADMIN_NOTES_MAX, INFO_MAX, MEMBER_MESSAGE_MAX } from '#lib/forms.js';

export const endPartnershipSchema = z.object({
	end_reason: z.string().trim().min(1, message('required')).max(INFO_MAX, message('too_long'))
});

/** A partnership the school makes itself, without request and offer. */
export const partnershipSchema = z
	.object({
		student_id: z.string().min(1, message('required')),
		member_id: z.string().min(1, message('required')),
		subject_ids: z.array(z.string()).min(1, message('required')),
		hours: hoursList,
		member_message: z.string().trim().max(MEMBER_MESSAGE_MAX, message('too_long'))
	})
	.superRefine(checkSubjectRows, { when: () => true });

/** Admins change what is taught and keep their notes there; empty clears them. */
export const partnershipEditSchema = z
	.object({
		subject_ids: z.array(z.string()).min(1, message('required')),
		hours: hoursList,
		admin_notes: z.string().trim().max(ADMIN_NOTES_MAX, message('too_long'))
	})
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
