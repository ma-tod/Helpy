import { describe, expect, it } from 'vitest';
import { reportStatus, toReportBody } from './report';

describe('toReportBody', () => {
	const data = {
		student_name: 'Emil Krüger',
		student_gender: 'male',
		student_year: 7,
		student_email: '',
		subject_ids: ['m', 'g'],
		hours: [2, 1],
		info: ''
	};

	it('pairs subjects with their hours', () => {
		expect(toReportBody(data).subjects).toEqual([
			{ subject_id: 'm', hours: 2 },
			{ subject_id: 'g', hours: 1 }
		]);
	});

	it('leaves an empty email out', () => {
		expect(toReportBody(data).student_email).toBeUndefined();
		expect(toReportBody({ ...data, student_email: 'emil@example.com' }).student_email).toBe(
			'emil@example.com'
		);
	});
});

it('calls a pending report "awaiting review"', () => {
	expect(reportStatus('pending')).toBe('awaiting_review');
	expect(reportStatus('declined')).toBe('declined');
});
