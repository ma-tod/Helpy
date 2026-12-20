import { expect, test } from 'vitest';
import type { Account, Partnership, Request, Student } from '#lib/server/api/client.js';
import { studentList, toStudentRows } from './student-list';

const student = (id: string, created_by: string, email?: string) =>
	({ id, name: id, year: 7, created_by, email }) as Student;
const request = (student_id: string, closed: boolean) => ({ student_id, closed }) as Request;
const partnership = (id: string, status: Partnership['status']) =>
	({ student: { id }, status }) as Partnership;

const rows = toStudentRows(
	[
		student('Paul', 'gone'),
		student('Emil', 'sabine', 'emil@schule.example'),
		student('Nele', 'admin'),
		student('Lina', 'sabine')
	],
	[
		{ id: 'sabine', name: 'Sabine Krüger', privileges: 'user' },
		{ id: 'admin', name: 'Karin Vogt', privileges: 'admin' }
	] as Account[],
	[request('Emil', false), request('Emil', true), request('Nele', true)],
	[partnership('Emil', 'active'), partnership('Emil', 'ended'), partnership('Nele', 'active')]
);
const names = (search: string, tab: 'all' | 'school') =>
	studentList(rows, search, tab).students.map((s) => s.name);

test('counts only what is running; admins and deleted accounts are no owners', () => {
	const row = (id: string) => rows.find((s) => s.id === id);
	expect(row('Emil')).toMatchObject({
		owner: 'Sabine Krüger',
		activePartnerships: 1,
		openRequests: 1
	});
	expect(row('Nele')).toMatchObject({ owner: null, ownerDeleted: false, openRequests: 0 });
	expect(row('Paul')).toMatchObject({ owner: null, ownerDeleted: true, activePartnerships: 0 });
});

test('sorted by name, searched by name, email and owner', () => {
	expect(names('', 'all')).toEqual(['Emil', 'Lina', 'Nele', 'Paul']);
	expect(names('', 'school')).toEqual(['Nele', 'Paul']);
	expect(names(' krüger', 'all')).toEqual(['Emil', 'Lina']);
	expect(names('schule.example', 'all')).toEqual(['Emil']);
	expect(studentList(rows, 'nele', 'all').counts).toEqual({ all: 1, school: 1 });
});
