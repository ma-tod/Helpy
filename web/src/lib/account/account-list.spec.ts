import { expect, test } from 'vitest';
import type { Account } from '#lib/server/api/client.js';
import { accountList, countBy, shortList, toAccountRow } from './account-list';

const account = (name: string, approval_status: Account['approval_status'], day = '01') =>
	({
		id: name,
		name,
		email: `${name.toLowerCase()}@school.test`,
		privileges: 'member',
		approval_status,
		created_at: `2026-12-${day}T10:00:00Z`,
		last_online: `2026-12-${day}T10:00:00Z`,
		admin_notes: 'secret'
	}) as Account;
const all = [
	account('Mira', 'approved'),
	account('Tom', 'pending', '12'),
	account('Aylin', 'approved'),
	account('Martin', 'pending', '10'),
	account('Finn', 'rejected')
].map(toAccountRow);
const names = (...args: [string, 'all' | 'pending' | 'approved' | 'rejected']) =>
	accountList(all, ...args).accounts.map((a) => a.name);

test('waiting accounts first, the longest waiting on top, the others by name', () => {
	expect(names('', 'all')).toEqual(['Martin', 'Tom', 'Aylin', 'Finn', 'Mira']);
	expect(names('', 'approved')).toEqual(['Aylin', 'Mira']);
});

test('searches name and email; the counts follow the search', () => {
	expect(names(' MI ', 'all')).toEqual(['Mira']);
	expect(names('tom@school', 'all')).toEqual(['Tom']);
	expect(accountList(all, 'm', 'rejected')).toEqual({
		accounts: [],
		counts: { all: 3, pending: 2, approved: 1, rejected: 0 }
	});
	expect(accountList(all, '', 'all').counts).toEqual({
		all: 5,
		pending: 2,
		approved: 2,
		rejected: 1
	});
});

test('last online only for accounts that can log in; notes stay on the server', () => {
	expect(all.find((a) => a.name === 'Tom')!.lastOnline).toBeNull();
	expect(all.find((a) => a.name === 'Mira')!.lastOnline).toBe('2026-12-01T10:00:00Z');
	expect(JSON.stringify(all)).not.toContain('secret');
});

test('countBy counts per account', () => {
	const count = countBy([{ by: 'a' }, { by: 'b' }, { by: 'a' }], (x) => x.by);
	expect([count('a'), count('b'), count('c')]).toEqual([2, 1, 0]);
});

test('shortList cuts after three', () => {
	expect(shortList([])).toBe('');
	expect(shortList(['a', 'b', 'c'])).toBe('a, b, c');
	expect(shortList(['a', 'b', 'c', 'd', 'e'])).toBe('a, b, c +2');
});
