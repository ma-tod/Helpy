import { TIME_ZONE } from '#lib/format.js';

/** "2026-12" for the month a time falls into, in the school's time zone. */
export function monthKey(date: Date): string {
	const parts = new Intl.DateTimeFormat('en-CA', {
		timeZone: TIME_ZONE,
		year: 'numeric',
		month: '2-digit'
	}).formatToParts(date);
	const part = (type: string) => parts.find((p) => p.type === type)!.value;
	return `${part('year')}-${part('month')}`;
}

/** The last `count` months up to and including the one `now` is in, oldest first. */
export function lastMonths(now: Date, count = 12): string[] {
	const [year, month] = monthKey(now).split('-').map(Number);
	return Array.from({ length: count }, (_, i) => {
		const index = year * 12 + month - 1 - (count - 1 - i);
		return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
	});
}

/** How many of the times fall into each month; times outside them are left out. */
export function perMonth(times: (string | null | undefined)[], months: string[]): number[] {
	const counts = new Map(months.map((month) => [month, 0]));
	for (const time of times) {
		if (!time) continue;
		const key = monthKey(new Date(time));
		const count = counts.get(key);
		if (count !== undefined) counts.set(key, count + 1);
	}
	return months.map((month) => counts.get(month)!);
}

/** Waiting the longest first. */
export const oldestFirst = (a: { createdAt: string }, b: { createdAt: string }) =>
	a.createdAt.localeCompare(b.createdAt);
