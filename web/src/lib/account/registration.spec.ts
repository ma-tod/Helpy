import { superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import { describe, expect, test } from 'vitest';
import { createAccountSchema, registerSchema, type RegisterOptions } from '#lib/account/schema.js';
import { toCreateBody, toRegisterBody } from './registration';

const options = { allowTeacher: true, allowPrice: true };

function formData(fields: Record<string, string | string[]>) {
	const data = new FormData();
	for (const [key, value] of Object.entries(fields)) {
		for (const v of Array.isArray(value) ? value : [value]) data.append(key, v);
	}
	return data;
}

/** Parses the fields like the registration action does. */
const validate = (fields: Record<string, string | string[]>, opts: RegisterOptions = options) =>
	superValidate(formData(fields), zod4(registerSchema(opts)));

const valid = {
	name: ' Jonas Weber ',
	gender: 'male',
	email: 'jonas@school.test',
	password: 'secret-123',
	public_bio: '',
	tos: 'on'
};

describe('registration form', () => {
	test('tutor with year, subjects and a German price', async () => {
		const form = await validate({
			...valid,
			privileges: 'member',
			year: '11',
			price: '10,50',
			subjects: ['a', 'b'],
			application: ' I am in 11b. '
		});
		expect(form.valid).toBe(true);
		expect(toRegisterBody(form.data, options)).toMatchObject({
			privileges: 'member',
			name: 'Jonas Weber',
			year: 11,
			price: 10.5,
			subjects: ['a', 'b'],
			application: 'I am in 11b.',
			tos_agreed: true
		});
	});

	test('a tutor from outside the school has no year', async () => {
		const form = await validate({ ...valid, privileges: 'member', year: '0' });
		expect(form.valid).toBe(true);
		expect(toRegisterBody(form.data, options)).toMatchObject({ year: null });
	});

	test('no price when the school turned it off', async () => {
		const opts = { ...options, allowPrice: false };
		const form = await validate({ ...valid, privileges: 'member', year: '11', price: 'x' }, opts);
		expect(form.valid).toBe(true);
		expect(toRegisterBody(form.data, opts)).toMatchObject({ price: 0 });
	});

	test('parent only sends the common fields', async () => {
		const form = await validate({
			...valid,
			privileges: 'user',
			year: '11',
			subjects: 'a',
			application: 'x'.repeat(1001)
		});
		expect(form.valid).toBe(true);
		expect(toRegisterBody(form.data, options)).toEqual({
			privileges: 'user',
			name: 'Jonas Weber',
			email: 'jonas@school.test',
			password: 'secret-123',
			gender: 'male',
			public_bio: '',
			tos_agreed: true
		});
	});

	test('teacher is refused when the school turned teachers off', async () => {
		const form = await validate(
			{ ...valid, privileges: 'teacher' },
			{ ...options, allowTeacher: false }
		);
		expect(form.valid).toBe(false);
		expect(form.errors.privileges).toEqual(['required']);
	});

	test('collects every problem as error keys and keeps the input', async () => {
		const form = await validate({
			privileges: 'member',
			name: '',
			gender: 'other',
			email: 'no-at-sign',
			password: 'short',
			public_bio: 'x'.repeat(301),
			year: '',
			price: '-1',
			application: 'x'.repeat(1001)
		});
		expect(form.valid).toBe(false);
		expect(form.errors).toEqual({
			name: ['required'],
			gender: ['required'],
			email: ['email_invalid'],
			password: ['password_short'],
			public_bio: ['too_long'],
			application: ['too_long'],
			year: ['required'],
			price: ['price_invalid'],
			tos: ['tos_required']
		});
		expect(form.data).toMatchObject({ email: 'no-at-sign', price: '-1' });
	});

	test('an empty email is only "required"', async () => {
		const form = await validate({ ...valid, privileges: 'user', email: ' ' });
		expect(form.errors.email).toEqual(['required']);
	});

	test("an empty email doesn't hide the tutor's problems", async () => {
		const form = await validate({ ...valid, privileges: 'member', email: '' });
		expect(form.errors).toEqual({ email: ['required'], year: ['required'] });
	});
});

describe('account created by an admin', () => {
	const create = (fields: Record<string, string | string[]>) =>
		superValidate(
			formData({ ...valid, ...fields }),
			zod4(createAccountSchema({ allowPrice: true }))
		);
	const extra = { year: '11', price: '8', subjects: ['a'] };

	test('each type only gets its own fields', async () => {
		const admin = await create({ ...extra, privileges: 'admin' });
		expect(admin.valid).toBe(true);
		expect(toCreateBody(admin.data, { allowPrice: true })).toEqual({
			privileges: 'admin',
			name: 'Jonas Weber',
			email: 'jonas@school.test',
			password: 'secret-123',
			gender: 'male',
			public_bio: ''
		});
		const tutor = await create({ ...extra, privileges: 'member' });
		expect(toCreateBody(tutor.data, { allowPrice: true })).toMatchObject({
			year: 11,
			price: 8,
			subjects: ['a']
		});
		expect(toCreateBody(tutor.data, { allowPrice: false })).toMatchObject({ price: 0 });
		const teacher = await create({ ...extra, privileges: 'teacher' });
		const body = toCreateBody(teacher.data, { allowPrice: true });
		expect(body).toMatchObject({ subjects: ['a'] });
		expect(body).not.toHaveProperty('year');
	});

	test('a tutor needs a school year', async () => {
		const form = await create({ privileges: 'member', price: 'x' });
		expect(form.errors).toEqual({ year: ['required'], price: ['price_invalid'] });
	});
});
