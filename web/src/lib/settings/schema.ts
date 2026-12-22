import { z } from 'zod';
import { message } from '#lib/fields.js';
import { normalizeDomain } from './settings';

export const LESSON_MINUTES_MIN = 15;
export const LESSON_MINUTES_MAX = 120;
/** The API's bounds for `min_year`/`max_year`. */
export const YEAR_FIRST = 1;
export const YEAR_LAST = 15;
export const REMINDER_INTERVAL_MAX = 60;

const schoolYear = z
	.number(message('invalid'))
	.int(message('invalid'))
	.min(YEAR_FIRST)
	.max(YEAR_LAST);

export const settingsSchema = z
	.object({
		allow_member_hours: z.boolean(),
		allow_member_price: z.boolean(),
		visible_contacts: z.boolean(),
		anonymize_student_names: z.boolean(),
		min_year: schoolYear,
		max_year: schoolYear,
		email_language: z.enum(['de', 'en']),
		new_request_recipients: z.enum(['matching_subjects', 'all']),
		auto_reminders_enabled: z.boolean(),
		reminder_interval_days: z
			.number(message('reminder_interval'))
			.int(message('reminder_interval'))
			.min(1, message('reminder_interval'))
			.max(REMINDER_INTERVAL_MAX, message('reminder_interval')),
		/** Empty: no limit. */
		reminder_max_count: z
			.number(message('invalid'))
			.int(message('invalid'))
			.min(1, message('invalid'))
			.optional(),
		lesson_minutes: z
			.number(message('invalid'))
			.int(message('invalid'))
			.min(LESSON_MINUTES_MIN, message('lesson_minutes'))
			.max(LESSON_MINUTES_MAX, message('lesson_minutes')),
		allow_outside_accounts: z.boolean(),
		allow_teacher_accounts: z.boolean(),
		domains: z.array(z.string()),
		/** A domain typed but not added yet (always so without JavaScript); saved with the rest. */
		new_domain: z
			.string()
			.refine((d) => !d.trim() || normalizeDomain(d) !== null, message('domain_invalid')),
		show_event_actors: z.boolean(),
		visible: z.array(z.string())
	})
	.refine((form) => form.min_year <= form.max_year, {
		path: ['max_year'],
		...message('year_range'),
		// Also when other fields already failed, so every problem is shown at once.
		when: () => true
	});
