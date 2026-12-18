import { describe, expect, test } from 'vitest';
import { guard, safeRedirect } from './guard';

describe('guard', () => {
	const url = new URL('http://site.test/partnerships?tab=ended');
	const account = (privileges: string, tos_agreed = true) =>
		({ privileges, tos_agreed }) as Parameters<typeof guard>[1];

	test('app pages need a login and remember where you wanted to go', () => {
		expect(guard('/(app)/partnerships', null, url)).toBe(
			'/login?redirectTo=%2Fpartnerships%3Ftab%3Dended'
		);
	});
	test('app pages need accepted terms', () => {
		expect(guard('/(app)', account('user', false), url)).toBe('/terms/accept');
	});
	test('admin pages only for admins', () => {
		expect(guard('/(app)/admin', account('member'), url)).toBe('/');
		expect(guard('/(app)/admin', account('admin'), url)).toBeNull();
	});
	test('parent screens only for users and teachers', () => {
		expect(guard('/(app)/(parent)/students', account('member'), url)).toBe('/');
		expect(guard('/(app)/(parent)/students', account('admin'), url)).toBe('/');
		expect(guard('/(app)/(parent)/students', account('teacher'), url)).toBeNull();
	});
	test('tutor screens only for members', () => {
		expect(guard('/(app)/(member)/find-requests', account('user'), url)).toBe('/');
		expect(guard('/(app)/(member)/find-requests', account('admin'), url)).toBe('/');
		expect(guard('/(app)/(member)/find-requests', account('member'), url)).toBeNull();
	});
	test('login and registration only when logged out', () => {
		expect(guard('/(auth)/login', account('user'), url)).toBe('/');
		expect(guard('/(auth)/login', null, url)).toBeNull();
	});
	test('accepting the terms only while they are open', () => {
		expect(guard('/terms/accept', null, url)).toBe('/login');
		expect(guard('/terms/accept', account('user'), url)).toBe('/');
		expect(guard('/terms/accept', account('user', false), url)).toBeNull();
	});
	test('public pages and unknown routes are open', () => {
		expect(guard('/terms', null, url)).toBeNull();
		expect(guard(null, null, url)).toBeNull();
	});
});

test.each([
	['/requests?x=1', '/requests?x=1'],
	[null, '/'],
	['https://evil.test', '/'],
	['//evil.test', '/'],
	['/\\evil.test', '/']
])('safeRedirect(%s)', (target, expected) => {
	expect(safeRedirect(target)).toBe(expected);
});
