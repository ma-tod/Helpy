import { z } from 'zod';
import { message } from '#lib/fields.js';
import { normalizeDomain } from './settings';

export const LESSON_MINUTES_MIN = 15;
export const LESSON_MINUTES_MAX = 120;

export const settingsSchema = z.object({
	allow_member_hours: z.boolean(),
	allow_member_price: z.boolean(),
	visible_contacts: z.boolean(),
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
});
