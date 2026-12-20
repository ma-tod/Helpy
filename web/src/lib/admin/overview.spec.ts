import { expect, test } from 'vitest';
import { lastMonths, monthKey, perMonth } from './overview';

test('months are counted in the school time zone', () => {
	// 23:30 UTC on 31 January is already February in Berlin.
	expect(monthKey(new Date('2026-01-31T23:30:00Z'))).toBe('2026-02');
});

test('the last months reach back over the turn of the year', () => {
	expect(lastMonths(new Date('2026-02-10T12:00:00Z'), 4)).toEqual([
		'2025-11',
		'2025-12',
		'2026-01',
		'2026-02'
	]);
});

test('counts per month, leaving out older ones and missing times', () => {
	const months = ['2026-01', '2026-02'];
	const times = ['2026-01-05T10:00:00Z', '2026-02-01T10:00:00Z', '2026-02-03T10:00:00Z'];
	expect(perMonth([...times, '2025-12-24T10:00:00Z', null], months)).toEqual([1, 2]);
});
