import type { Account } from '#lib/server/api/client.js';
import type { StatusKey } from '#lib/status.js';

export type ApprovalStatus = Account['approval_status'];
export const ACCOUNT_TABS = ['all', 'pending', 'approved', 'rejected'] as const;
export type AccountTab = (typeof ACCOUNT_TABS)[number];

/** The badge for an account's approval. */
export const approvalStatus: Record<ApprovalStatus, StatusKey> = {
	pending: 'awaiting_approval',
	approved: 'approved',
	rejected: 'rejected'
};

/** The admin list an account is in (tutors have their own), also the first part of its page's address. */
export const listOf = (role: Account['privileges']) => (role === 'member' ? 'tutors' : 'accounts');

/** What the list needs of an account; only this goes to the browser (no notes etc.). */
export function toAccountRow(a: Account) {
	return {
		id: a.id,
		name: a.name,
		email: a.email ?? '',
		/** Until the holder opens the link in the mail. */
		emailConfirmed: a.email_verified ?? true,
		role: a.privileges,
		/** Tutors only; null for a tutor from outside the school. */
		year: a.year ?? null,
		approval: a.approval_status,
		createdAt: a.created_at,
		// The API starts with the time of registration, but nobody gets in before the approval.
		lastOnline: a.approval_status === 'approved' ? (a.last_online ?? null) : null
	};
}

export type AccountRow = ReturnType<typeof toAccountRow>;

/**
 * The admin's list: accounts whose name or email contains `search`, narrowed to the tab. `counts` are per tab
 * within the search. Waiting ones come first, the longest waiting on top, the others by name.
 */
export function accountList<Row extends AccountRow>(rows: Row[], search: string, tab: AccountTab) {
	const needle = search.trim().toLocaleLowerCase();
	const found = rows.filter((a) =>
		[a.name, a.email].some((text) => text.toLocaleLowerCase().includes(needle))
	);
	const count = (approval: ApprovalStatus) => found.filter((a) => a.approval === approval).length;
	const counts: Record<AccountTab, number> = {
		all: found.length,
		pending: count('pending'),
		approved: count('approved'),
		rejected: count('rejected')
	};
	const accounts = found
		.filter((a) => tab === 'all' || a.approval === tab)
		.sort((a, b) => {
			const [aWaits, bWaits] = [a, b].map((x) => x.approval === 'pending');
			if (aWaits !== bWaits) return aWaits ? -1 : 1;
			return aWaits ? a.createdAt.localeCompare(b.createdAt) : a.name.localeCompare(b.name);
		});
	return { counts, accounts };
}

/** How many items belong to an account: `countBy(students, (s) => s.created_by)(account.id)`. */
export function countBy<T>(items: T[], accountId: (item: T) => string): (id: string) => number {
	const counts = new Map<string, number>();
	for (const id of items.map(accountId)) counts.set(id, (counts.get(id) ?? 0) + 1);
	return (id) => counts.get(id) ?? 0;
}

/** "Maths, German, English +2": the first few of a long list and how many more there are. */
export function shortList(items: string[], max = 3): string {
	const more = items.length - max;
	return items.slice(0, max).join(', ') + (more > 0 ? ` +${more}` : '');
}
