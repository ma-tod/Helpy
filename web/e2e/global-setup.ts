import { adminToken, api, SCHOOL_DOMAIN } from './api';

/** Settings and subjects the tests rely on; safe to run again on the same database. */
export default async function globalSetup() {
	const token = await adminToken();
	// The seeded admin starts like any account created for someone: terms not accepted yet.
	await api('POST', '/accounts/me/tos', undefined, token);
	await api(
		'PATCH',
		'/settings/feature-flags',
		{
			allow_teacher_accounts: true,
			allow_outside_accounts: true,
			allow_member_price: true,
			outside_account_email_domains: [SCHOOL_DOMAIN]
		},
		token
	);

	const subjects = await api<{ label: string }[]>('GET', '/subjects');
	for (const label of ['Maths', 'German']) {
		if (!subjects.some((s) => s.label === label)) {
			await api('POST', '/subjects', { label }, token);
		}
	}
}
