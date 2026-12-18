import { beforeAll, describe, expect, test } from 'vitest';
import { setLocale } from '#lib/paraglide/runtime.js';
import { deleteText, summarize, summaryText, type StudentSummary } from './students';

beforeAll(() => setLocale('en', { reload: false }));

const labels: Record<string, string> = { m: 'Maths', e: 'English' };
const request = (student_id: string, subjects: string[], closed = false) => ({
	student_id,
	closed,
	subjects: subjects.map((subject_id) => ({ subject_id }))
});

describe('summarize', () => {
	test('counts only the given student, open and all', () => {
		const summary = summarize(
			'a',
			[request('a', ['m', 'e']), request('a', ['m'], true), request('b', ['e'])],
			[
				{ student: { id: 'a' }, status: 'active' },
				{ student: { id: 'a' }, status: 'ended' },
				{ student: { id: 'b' }, status: 'active' }
			],
			(id) => labels[id]
		);
		expect(summary).toEqual({
			openRequests: [['Maths', 'English']],
			activePartnerships: 1,
			requests: 2,
			partnerships: 2
		});
	});
});

describe('texts', () => {
	const summary = (over: Partial<StudentSummary>): StudentSummary => ({
		openRequests: [],
		activePartnerships: 0,
		requests: 0,
		partnerships: 0,
		...over
	});

	test('one open request names its subjects', () => {
		expect(summaryText(summary({ openRequests: [['Maths', 'English']] }))).toBe(
			'1 open request: Maths and English'
		);
	});
	test('otherwise counts', () => {
		expect(summaryText(summary({ openRequests: [['Maths']], activePartnerships: 1 }))).toBe(
			'1 open request, 1 partnership'
		);
		expect(summaryText(summary({ openRequests: [['Maths'], ['English']] }))).toBe(
			'2 open requests'
		);
		expect(summaryText(summary({}))).toBe('No open request yet.');
	});
	test('delete dialog lists what goes with the student', () => {
		expect(deleteText(summary({ requests: 2, partnerships: 1 }))).toBe(
			"This also deletes 2 requests and 1 partnership. This can't be undone."
		);
		expect(deleteText(summary({}))).toBe("This can't be undone.");
	});
});
