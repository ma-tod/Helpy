import { superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import { describe, expect, test } from 'vitest';
import { requestSchema } from './schemas';

function formData(fields: Record<string, string | string[]>) {
	const data = new FormData();
	for (const [key, value] of Object.entries(fields)) {
		for (const v of Array.isArray(value) ? value : [value]) data.append(key, v);
	}
	return data;
}

const validate = (fields: Record<string, string | string[]>) =>
	superValidate(formData(fields), zod4(requestSchema));

describe('request form', () => {
	test('subjects and hours come as parallel lists', async () => {
		const form = await validate({
			student_id: 's1',
			subject_ids: ['maths', 'english'],
			hours: ['2', '1'],
			public_info: ' Fractions. '
		});
		expect(form.valid).toBe(true);
		expect(form.data).toEqual({
			student_id: 's1',
			subject_ids: ['maths', 'english'],
			hours: [2, 1],
			public_info: 'Fractions.'
		});
	});

	test('a student and at least one subject are needed', async () => {
		const form = await validate({ student_id: '', public_info: '' });
		expect(form.errors.student_id).toEqual(['required']);
		expect(form.errors.subject_ids?._errors).toEqual(['required']);
	});

	test('each subject only once, hours from 1 to 10', async () => {
		const form = await validate({
			student_id: 's1',
			subject_ids: ['maths', 'maths'],
			hours: ['0', '11']
		});
		expect(form.errors.subject_ids?.[1]).toEqual(['subject_twice']);
		expect(form.errors.hours?.[0]).toEqual(['invalid']);
		expect(form.errors.hours?.[1]).toEqual(['invalid']);
	});
});
