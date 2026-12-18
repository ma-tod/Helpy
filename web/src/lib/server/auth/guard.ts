import type { Account } from '#lib/server/api/client.js';

/** Accounts that look for tutoring: they see the (parent) pages. */
export const PARENT_ROLES: string[] = ['user', 'teacher'];

/** Where to send someone who isn't allowed on a page, or null if they may stay. */
export function guard(routeId: string | null, account: Account | null, url: URL): string | null {
	if (routeId === null) return null;

	if (routeId.startsWith('/(app)')) {
		if (!account) return `/login?redirectTo=${encodeURIComponent(url.pathname + url.search)}`;
		if (!account.tos_agreed) return '/terms/accept';
		if (routeId.startsWith('/(app)/admin') && account.privileges !== 'admin') return '/';
		// Screens of people looking for tutoring (students, requests, offers for me).
		if (routeId.startsWith('/(app)/(parent)') && !PARENT_ROLES.includes(account.privileges)) {
			return '/';
		}
		// Screens of tutors (find requests, my offers, reports).
		if (routeId.startsWith('/(app)/(member)') && account.privileges !== 'member') return '/';
		return null;
	}
	if (routeId.startsWith('/(auth)')) {
		return account ? '/' : null;
	}
	if (routeId === '/terms/accept') {
		if (!account) return '/login';
		return account.tos_agreed ? '/' : null;
	}
	return null;
}

/** Only paths on this site, so `?redirectTo=` can't send people to another website. */
export function safeRedirect(target: string | null): string {
	if (!target || !target.startsWith('/') || target.startsWith('//') || target.startsWith('/\\')) {
		return '/';
	}
	return target;
}
