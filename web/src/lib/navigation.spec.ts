import { expect, test, vi } from 'vitest';
import { isActive, navigation, roles } from './navigation';

vi.mock('#lib/paraglide/messages.js', () => ({ m: new Proxy({}, { get: () => () => '' }) }));

test.each([
	['/', '/', true],
	['/', '/requests', false],
	['/admin', '/admin/accounts', false],
	['/admin/accounts', '/admin/accounts', true],
	['/admin/accounts', '/admin/accounts/123', true],
	['/requests', '/requests-old', false]
])('isActive(%s, %s)', (href, pathname, active) => {
	expect(isActive(href, pathname)).toBe(active);
});

test('every role has a menu without duplicate links', () => {
	for (const role of roles) {
		const hrefs = navigation[role].map((item) => item.href);
		expect(new Set(hrefs).size).toBe(hrefs.length);
	}
});
