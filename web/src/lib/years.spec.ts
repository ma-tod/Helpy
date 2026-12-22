import { expect, test } from 'vitest';
import { apiYear, EXTERNAL, isYearRefused, yearChoices } from './years';

test('the school range, plus a year an item already has outside it', () => {
	expect(yearChoices({ min: 5, max: 8 })).toEqual([5, 6, 7, 8]);
	expect(yearChoices({ min: 5, max: 8 }, 7)).toEqual([5, 6, 7, 8]);
	expect(yearChoices({ min: 5, max: 8 }, 13)).toEqual([5, 6, 7, 8, 13]);
	expect(yearChoices({ min: 5, max: 8 }, 3)).toEqual([3, 5, 6, 7, 8]);
	// External isn't a year.
	expect(yearChoices({ min: 5, max: 8 }, null)).toEqual([5, 6, 7, 8]);
});

test('external is sent as no year', () => {
	expect(apiYear(EXTERNAL)).toBeNull();
	expect(apiYear(11)).toBe(11);
});

test("tells the API's year refusal from other 422s", () => {
	expect(isYearRefused({ detail: 'the year has to be between 5 and 13' })).toBe(true);
	expect(isYearRefused({ detail: [{ loc: ['body', 'email'], msg: 'invalid' }] })).toBe(false);
	expect(isYearRefused(undefined)).toBe(false);
});
