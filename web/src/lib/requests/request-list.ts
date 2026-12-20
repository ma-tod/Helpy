import type { StatusKey } from '#lib/status.js';

export const REQUEST_TABS = ['all', 'hidden', 'open', 'closed'] as const;
export type RequestTab = (typeof REQUEST_TABS)[number];

/** A request in the admin's list. */
export interface RequestRow {
	id: string;
	student: string;
	year: number | null;
	/** Who made it; null if that account is deleted. */
	owner: string | null;
	/** Hidden ones wait for the school to publish them. */
	state: Exclude<RequestTab, 'all'>;
	/** Closed because tutoring was found. */
	placed: boolean;
	/** What is still open, or was when it was closed. */
	subjects: { label: string; hours: number }[];
	/** Offers nobody has decided on yet. */
	offers: number;
	createdAt: string;
}

/** Closed counts first: a hidden request can be closed too. */
export function requestState(request: {
	closed: boolean;
	visibility_status?: 'hidden' | 'public';
}): RequestRow['state'] {
	if (request.closed) return 'closed';
	return request.visibility_status === 'public' ? 'open' : 'hidden';
}

export const requestStatus = (row: Pick<RequestRow, 'state' | 'placed'>): StatusKey =>
	row.state === 'closed' && row.placed ? 'placed' : row.state;

const ORDER: RequestRow['state'][] = ['hidden', 'open', 'closed'];

/**
 * The admin's list: requests whose student or owner contains `search`, narrowed to the tab. `counts` are per tab
 * within the search. Hidden ones come first, the longest waiting on top; then open and closed ones, newest first.
 */
export function requestList(rows: RequestRow[], search: string, tab: RequestTab) {
	const needle = search.trim().toLocaleLowerCase();
	const found = rows.filter((r) =>
		[r.student, r.owner ?? ''].some((text) => text.toLocaleLowerCase().includes(needle))
	);
	const count = (state: RequestRow['state']) => found.filter((r) => r.state === state).length;
	const counts: Record<RequestTab, number> = {
		all: found.length,
		hidden: count('hidden'),
		open: count('open'),
		closed: count('closed')
	};
	const requests = found
		.filter((r) => tab === 'all' || r.state === tab)
		.sort((a, b) => {
			if (a.state !== b.state) return ORDER.indexOf(a.state) - ORDER.indexOf(b.state);
			const older = a.createdAt.localeCompare(b.createdAt);
			return a.state === 'hidden' ? older : -older;
		});
	return { counts, requests };
}
