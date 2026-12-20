import { resolve } from '$app/paths';
import BookOpenIcon from '@lucide/svelte/icons/book-open';
import CircleUserRoundIcon from '@lucide/svelte/icons/circle-user-round';
import ClipboardListIcon from '@lucide/svelte/icons/clipboard-list';
import GraduationCapIcon from '@lucide/svelte/icons/graduation-cap';
import HandshakeIcon from '@lucide/svelte/icons/handshake';
import InboxIcon from '@lucide/svelte/icons/inbox';
import LayoutDashboardIcon from '@lucide/svelte/icons/layout-dashboard';
import MegaphoneIcon from '@lucide/svelte/icons/megaphone';
import SearchIcon from '@lucide/svelte/icons/search';
import SendIcon from '@lucide/svelte/icons/send';
import SettingsIcon from '@lucide/svelte/icons/settings';
import UsersIcon from '@lucide/svelte/icons/users';
import type { Component } from 'svelte';
import { m } from '#lib/paraglide/messages.js';

/** Same values as `Privileges` in the API. */
export type Role = 'user' | 'teacher' | 'member' | 'admin';
export const roles: readonly Role[] = ['user', 'teacher', 'member', 'admin'];

export function isRole(value: string): value is Role {
	return (roles as readonly string[]).includes(value);
}

export interface NavItem {
	/** A plain path without params; link to it with `menuHref`. */
	href: string;
	label: () => string;
	icon: Component;
}

const parentNav: NavItem[] = [
	{ href: '/', label: m.nav_overview, icon: LayoutDashboardIcon },
	{ href: '/students', label: m.nav_my_students, icon: UsersIcon },
	{ href: '/requests', label: m.nav_my_requests, icon: ClipboardListIcon },
	{ href: '/offers', label: m.nav_offers_for_me, icon: InboxIcon },
	{ href: '/partnerships', label: m.nav_partnerships, icon: HandshakeIcon },
	{ href: '/profile', label: m.nav_profile, icon: CircleUserRoundIcon }
];

/** Main menu per role; teachers use the same screens as parents. */
export const navigation: Record<Role, NavItem[]> = {
	user: parentNav,
	teacher: parentNav,
	member: [
		{ href: '/', label: m.nav_overview, icon: LayoutDashboardIcon },
		{ href: '/find-requests', label: m.nav_find_requests, icon: SearchIcon },
		{ href: '/my-offers', label: m.nav_my_offers, icon: SendIcon },
		{ href: '/partnerships', label: m.nav_partnerships, icon: HandshakeIcon },
		{ href: '/profile', label: m.nav_profile, icon: CircleUserRoundIcon }
	],
	admin: [
		{ href: '/admin', label: m.nav_overview, icon: LayoutDashboardIcon },
		{ href: '/admin/accounts', label: m.nav_accounts, icon: CircleUserRoundIcon },
		{ href: '/admin/tutors', label: m.nav_tutors, icon: GraduationCapIcon },
		{ href: '/admin/students', label: m.nav_students, icon: UsersIcon },
		{ href: '/admin/requests', label: m.nav_requests, icon: ClipboardListIcon },
		{ href: '/admin/offers', label: m.nav_offers, icon: InboxIcon },
		{ href: '/admin/partnerships', label: m.nav_partnerships, icon: HandshakeIcon },
		{ href: '/admin/reports', label: m.nav_reports, icon: MegaphoneIcon },
		{ href: '/admin/subjects', label: m.nav_subjects, icon: BookOpenIcon },
		{ href: '/admin/settings', label: m.nav_settings, icon: SettingsIcon }
	]
};

/**
 * `resolve()` for the menu's fixed paths. TypeScript can't check a union of all the app's paths against it (too
 * many routes), and some admin paths have no page yet.
 */
export const menuHref = (path: string) => (resolve as (path: string) => string)(path);

export const profileHref: Record<Role, string> = {
	user: '/profile',
	teacher: '/profile',
	member: '/profile',
	admin: '/profile'
};

export const roleLabel: Record<Role, () => string> = {
	user: m.role_user,
	teacher: m.role_teacher,
	member: m.role_member,
	admin: m.role_admin
};

/** A menu item is active on its own page and on pages below it; the overviews only on themselves. */
export function isActive(href: string, pathname: string): boolean {
	if (href === '/' || href === '/admin') return pathname === href;
	return pathname === href || pathname.startsWith(`${href}/`);
}
