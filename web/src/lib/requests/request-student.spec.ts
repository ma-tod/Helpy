import { expect, test } from 'vitest';
import type { Request } from '#lib/server/api/client.js';
import { requestStudent, studentLine } from './request-student';

const request = (more: Partial<Request>) => more as Request;

test('names the student only when the API sends the name', () => {
	const named = requestStudent(
		request({ student_name: 'Emil', student_year: 7, student_gender: 'male' })
	);
	expect(named).toEqual({ name: 'Emil', year: 7, gender: 'male' });
	expect(studentLine(named!)).toBe('For Emil (boy, year 7)');

	const anonymous = requestStudent(request({ student_year: 9, student_gender: 'female' }));
	expect(studentLine(anonymous!)).toBe('For a girl in year 9');
	expect(studentLine({ name: null, year: 5, gender: 'diverse' })).toBe('For a person in year 5');
});

test('nothing without the student', () => {
	expect(requestStudent(request({}))).toBeNull();
});
