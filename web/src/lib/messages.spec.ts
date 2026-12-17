import { expect, test } from 'vitest';
import de from '../../messages/de.json';
import en from '../../messages/en.json';

// A missing translation would silently fall back to English.
test('English and German have the same messages', () => {
	expect(Object.keys(de).sort()).toEqual(Object.keys(en).sort());
});
