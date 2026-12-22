import type { components } from '#lib/server/api/schema.js';

type Flags = components['schemas']['FeatureFlagsOut'];
type Privilege = components['schemas']['Privileges'];

/**
 * The history entries an admin decides about, per item: only the roles that see that history on the website
 * (a request's owner, the tutor of an offer or report, both sides of a partnership), and only entries that
 * reach them - deleted items have no history, and partnership notes are admin-only anyway. Similar entries
 * share a row; every other type keeps what it has.
 */
export const EVENT_GROUPS = [
	{
		item: 'request',
		roles: ['user', 'teacher'],
		rows: [
			{ id: 'request.created', types: ['request.created'] },
			{ id: 'request.updated', types: ['request.updated'] },
			{ id: 'request.closed', types: ['request.closed'] },
			{ id: 'request.seen', types: ['request.seen_by_admin'] }
		]
	},
	{
		item: 'offer',
		roles: ['member'],
		rows: [
			{ id: 'offer.created', types: ['offer.created', 'offer.updated'] },
			{ id: 'offer.forwarded', types: ['offer.forwarded'] },
			{ id: 'offer.decided', types: ['offer.accepted', 'offer.declined'] },
			{ id: 'offer.withdrawn', types: ['offer.withdrawn', 'offer.resubmitted'] },
			{ id: 'offer.shrunk', types: ['offer.shrunk'] },
			{ id: 'offer.seen', types: ['offer.seen_by_admin'] }
		]
	},
	{
		item: 'partnership',
		roles: ['user', 'member', 'teacher'],
		rows: [
			{ id: 'partnership.created', types: ['partnership.created'] },
			{ id: 'partnership.subjects', types: ['partnership.subjects_changed'] },
			{ id: 'partnership.ended', types: ['partnership.ended'] }
		]
	},
	{
		item: 'draft',
		roles: ['member'],
		rows: [
			{ id: 'draft.created', types: ['draft.created', 'draft.updated'] },
			{ id: 'draft.decided', types: ['draft.accepted', 'draft.declined'] },
			{ id: 'draft.withdrawn', types: ['draft.withdrawn'] }
		]
	}
] as const satisfies {
	item: string;
	roles: Privilege[];
	rows: { id: string; types: string[] }[];
}[];

/** A ticked box: who sees which row, e.g. `offer.decided:member`. */
const tick = (row: string, role: Privilege) => `${row}:${role}`;

/** `school.de`, also from `@School.de `; `null` if it isn't a plain domain. */
export function normalizeDomain(text: string): string | null {
	const domain = text.trim().replace(/^@/, '').toLowerCase();
	return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(domain) ? domain : null;
}

export function toSettingsForm(flags: Flags) {
	const visibility = flags.event_visibility;
	return {
		allow_member_hours: flags.allow_member_hours,
		allow_member_price: flags.allow_member_price,
		visible_contacts: flags.visible_contacts,
		anonymize_student_names: flags.anonymize_student_names,
		min_year: flags.min_year,
		max_year: flags.max_year,
		email_language: flags.email_language,
		new_request_recipients: flags.new_request_recipients,
		auto_reminders_enabled: flags.auto_reminders_enabled,
		reminder_interval_days: flags.reminder_interval_days,
		reminder_max_count: flags.reminder_max_count ?? undefined,
		lesson_minutes: flags.lesson_minutes,
		allow_outside_accounts: flags.allow_outside_accounts,
		allow_teacher_accounts: flags.allow_teacher_accounts,
		domains: flags.outside_account_email_domains,
		new_domain: '',
		show_event_actors: flags.show_event_actors,
		// A shared row is ticked only if all its entries are visible.
		visible: EVENT_GROUPS.flatMap(({ roles, rows }) =>
			rows.flatMap((row) =>
				roles
					.filter((role) => row.types.every((type) => visibility[type]?.includes(role)))
					.map((role) => tick(row.id, role))
			)
		)
	};
}
export type SettingsForm = ReturnType<typeof toSettingsForm>;

/** What the API gets: the whole form, a domain still in the field included, visibility merged into `current`. */
export function toFlagsUpdate(
	form: Omit<SettingsForm, 'reminder_max_count'> & { reminder_max_count?: number },
	current: Flags['event_visibility']
) {
	const { domains, new_domain, visible, ...rest } = form;
	const added = new_domain.trim() ? normalizeDomain(new_domain) : null;
	const event_visibility = { ...current };
	for (const { roles, rows } of EVENT_GROUPS) {
		for (const row of rows) {
			const shown = roles.filter((role) => visible.includes(tick(row.id, role)));
			for (const type of row.types) {
				const others = (current[type] ?? []).filter((p) => !(roles as Privilege[]).includes(p));
				event_visibility[type] = [...others, ...shown];
			}
		}
	}
	return {
		...rest,
		// The API's null removes the limit; leaving it out would keep the old one.
		reminder_max_count: rest.reminder_max_count ?? null,
		outside_account_email_domains: added ? [...domains, added] : domains,
		event_visibility
	};
}

export { tick as visibilityTick };
