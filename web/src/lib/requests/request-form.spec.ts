import { expect, test } from 'vitest';
import type { Request, Subject } from '#lib/server/api/client.js';
import { withOwnSubjects } from '#lib/subject-rows.js';
import { requestChanges, requestFormData } from './request-form';

const request = {
	subjects: [
		{ subject_id: 'm', hours: 1.5 },
		{ subject_id: 'e', hours: 1 }
	],
	public_info: 'Fractions.'
} as Request;

test('nothing is sent for an unchanged form, so fractions stay as they are', () => {
	const form = requestFormData(request);
	expect(form.hours).toEqual([2, 1]);
	expect(requestChanges(form, request)).toEqual({});
});

test('only what changed is sent', () => {
	const form = requestFormData(request);
	expect(requestChanges({ ...form, public_info: '' }, request)).toEqual({ public_info: '' });
	expect(requestChanges({ ...form, hours: [3, 1] }, request)).toEqual({
		subjects: [
			{ subject_id: 'm', hours: 3 },
			{ subject_id: 'e', hours: 1 }
		]
	});
	expect(requestChanges({ ...form, subject_ids: ['e'], hours: [1] }, request)).toEqual({
		subjects: [{ subject_id: 'e', hours: 1 }]
	});
});

test('subjects that were turned off stay selectable only where the request has them', () => {
	const subjects = [
		{ id: 'm', label: 'Maths', active: true },
		{ id: 'e', label: 'English', active: false },
		{ id: 'l', label: 'Latin', active: false }
	] as Subject[];
	expect(withOwnSubjects([{ id: 'm', label: 'Maths' }], request.subjects, subjects)).toEqual([
		{ id: 'm', label: 'Maths' },
		{ id: 'e', label: 'English (no longer available)' }
	]);
});
