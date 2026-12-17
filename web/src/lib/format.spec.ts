import { describe, expect, test, vi } from 'vitest';
import { formatHours, hourBlocks, initials } from './format';

vi.mock('#lib/paraglide/runtime.js', () => ({ getLocale: () => 'en' }));

describe('initials', () => {
	test('first and last word', () => expect(initials('Sabine Maria Krüger')).toBe('SK'));
	test('single word', () => expect(initials('admin')).toBe('A'));
	test('extra spaces', () => expect(initials('  Mira   Yılmaz ')).toBe('MY'));
});

test('formatHours uses the language', () => {
	expect(formatHours(1.5, 'de')).toBe('1,5');
	expect(formatHours(1.5, 'en')).toBe('1.5');
	expect(formatHours(2)).toBe('2');
});

test.each([
	[0, []],
	[1, ['full']],
	[1.5, ['full', 'half']],
	[2, ['full', 'full']],
	[0.25, ['half']],
	[1.2, ['full']],
	[-1, []]
])('hourBlocks(%s)', (hours, blocks) => {
	expect(hourBlocks(hours)).toEqual(blocks);
});
