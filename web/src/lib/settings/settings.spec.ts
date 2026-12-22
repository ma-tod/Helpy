import { expect, test } from 'vitest';
import type { components } from '#lib/server/api/schema.js';
import { normalizeDomain, toFlagsUpdate, toSettingsForm } from './settings';

const flags = {
	allow_member_hours: true,
	allow_member_price: false,
	visible_contacts: false,
	anonymize_student_names: true,
	allow_outside_accounts: false,
	outside_account_email_domains: ['school.de'],
	allow_teacher_accounts: true,
	auto_reminders_enabled: false,
	reminder_interval_days: 7,
	reminder_max_count: null,
	show_event_actors: false,
	lesson_minutes: 45,
	min_year: 5,
	max_year: 13,
	email_language: 'de',
	new_request_recipients: 'matching_subjects',
	event_visibility: {
		'request.created': ['user', 'member', 'teacher'],
		'offer.accepted': ['member'],
		'offer.declined': [],
		'offer.deleted': ['member']
	}
} as components['schemas']['FeatureFlagsOut'];

test('a shared row is ticked only if every entry of it is', () => {
	const { visible } = toSettingsForm(flags);
	expect(visible).toEqual(['request.created:user', 'request.created:teacher']);
});

test('sends the ticks merged into what is there, with a typed domain', () => {
	const form = {
		...toSettingsForm(flags),
		new_domain: ' @Parents.School.de',
		visible: ['request.created:teacher', 'offer.decided:member']
	};
	const update = toFlagsUpdate(form, flags.event_visibility);
	expect(update.outside_account_email_domains).toEqual(['school.de', 'parents.school.de']);
	expect(update).not.toHaveProperty('visible');
	const visibility = update.event_visibility;
	// Roles nobody decides about here, and types not on the page, stay as they were.
	expect(visibility['request.created']).toEqual(['member', 'teacher']);
	expect(visibility['offer.declined']).toEqual(['member']);
	expect(visibility['offer.deleted']).toEqual(['member']);
	expect(visibility['request.closed']).toEqual([]);
});

test('only plain domains', () => {
	expect(normalizeDomain(' @School.DE ')).toBe('school.de');
	expect(normalizeDomain('school')).toBeNull();
	expect(normalizeDomain('a b.de')).toBeNull();
	expect(normalizeDomain('mail@school.de')).toBeNull();
});

test('an emptied reminder limit is sent as none', () => {
	const form = {
		...toSettingsForm({ ...flags, reminder_max_count: 3 }),
		reminder_max_count: undefined
	};
	expect(toFlagsUpdate(form, flags.event_visibility).reminder_max_count).toBeNull();
	expect(toSettingsForm({ ...flags, reminder_max_count: 3 }).reminder_max_count).toBe(3);
});
