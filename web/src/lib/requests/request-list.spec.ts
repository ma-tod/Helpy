import { expect, test } from 'vitest';
import {
	requestList,
	requestState,
	requestStatus,
	type RequestRow,
	type RequestTab
} from './request-list';

const row = (student: string, state: RequestRow['state'], day: string, owner = 'Sabine Krüger') =>
	({ student, state, owner, createdAt: `2026-12-${day}T10:00:00Z` }) as RequestRow;
const all = [
	row('Paul', 'closed', '05'),
	row('Emil', 'open', '08'),
	row('Marie', 'hidden', '12', 'Petra Hoffmann'),
	row('Ben', 'open', '10'),
	row('Lina', 'hidden', '11'),
	row('Finn', 'closed', '06')
];
const names = (search: string, tab: RequestTab) =>
	requestList(all, search, tab).requests.map((r) => r.student);

test('hidden ones first, the longest waiting on top, then open and closed, newest first', () => {
	expect(names('', 'all')).toEqual(['Lina', 'Marie', 'Ben', 'Emil', 'Finn', 'Paul']);
	expect(names('', 'open')).toEqual(['Ben', 'Emil']);
});

test('searches student and owner; the counts follow the search', () => {
	expect(names(' mari', 'all')).toEqual(['Marie']);
	expect(names('hoffmann', 'all')).toEqual(['Marie']);
	expect(requestList(all, 'krüger', 'all').counts).toEqual({
		all: 5,
		hidden: 1,
		open: 2,
		closed: 2
	});
	// Requests of deleted accounts are still found by the student.
	const orphan = { ...row('Kim', 'open', '01'), owner: null };
	expect(requestList([orphan], 'kim', 'all').requests).toHaveLength(1);
});

test('a closed request is closed, hidden or not; placed ones say so', () => {
	expect(requestState({ closed: true, visibility_status: 'hidden' })).toBe('closed');
	expect(requestState({ closed: false, visibility_status: 'hidden' })).toBe('hidden');
	expect(requestState({ closed: false, visibility_status: 'public' })).toBe('open');
	expect(requestStatus({ state: 'closed', placed: true })).toBe('placed');
	expect(requestStatus({ state: 'closed', placed: false })).toBe('closed');
	expect(requestStatus({ state: 'hidden', placed: false })).toBe('hidden');
});
