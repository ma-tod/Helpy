import { expect, test } from 'vitest';
import type { Account, Request, Subject } from '#lib/server/api/client.js';
import { labelProblem, subjectList } from './subject-list';

const subjects = [
	{ id: 'w', label: 'Crafts', active: false },
	{ id: 'm', label: 'Maths', active: true },
	{ id: 'e', label: 'English', active: true }
] as Subject[];
const request = (closed: boolean, ...ids: string[]) =>
	({ closed, subjects: ids.map((subject_id) => ({ subject_id, hours: 1 })) }) as Request;
const account = (privileges: string, approval_status: string) =>
	({ privileges, approval_status, subjects: ['m'] }) as Account;

test('by name, turned off ones last, with open requests and approved tutors', () => {
	const list = subjectList(
		subjects,
		[request(false, 'm', 'e'), request(false, 'm'), request(true, 'w')],
		[
			account('member', 'approved'),
			account('member', 'pending'),
			account('teacher', 'approved'),
			{ privileges: 'user', approval_status: 'approved' } as Account
		]
	);
	expect(list.map((s) => [s.label, s.openRequests, s.tutors])).toEqual([
		['English', 1, 0],
		['Maths', 2, 1],
		['Crafts', 0, 0]
	]);
});

test('refuses a name that is taken, however it is written', () => {
	expect(labelProblem(' maths ', '', subjects)).toBe('subject_exists');
	expect(labelProblem('crafts', '', subjects)).toBe('subject_exists_off');
	expect(labelProblem('Physics', '', subjects)).toBeNull();
	// Changing only how its own name is written is fine.
	expect(labelProblem('MATHS', 'm', subjects)).toBeNull();
});
