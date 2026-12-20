import { describe, expect, test } from 'vitest';
import { likelyStudents, reportList, type ReportTab, type ReviewReport } from './report-review';

const report = (student: string, member: string, sent: string, decided?: string) =>
	({
		id: student,
		student: { name: student, year: 7, email: null },
		member: { id: member, name: member },
		status: decided ? 'declined' : 'pending',
		createdAt: `2026-${sent}T10:00:00Z`,
		respondedAt: decided ? `2026-${decided}T10:00:00Z` : null
	}) as ReviewReport;

const reports = [
	report('Emil', 'Jonas', '12-03'),
	report('Lina', 'Aylin', '12-01'),
	report('Paul', 'Jonas', '11-01', '11-05'),
	report('Ida', 'Mira', '10-01', '12-10')
];
const names = (search: string, tab: ReportTab) =>
	reportList(reports, search, tab).reports.map((r) => r.student.name);

describe('reportList', () => {
	test('the longest waiting is on top, then the latest decision', () => {
		expect(names('', 'pending')).toEqual(['Lina', 'Emil']);
		expect(names('', 'done')).toEqual(['Ida', 'Paul']);
	});

	test('searches student and tutor; the counts follow the search', () => {
		expect(names(' lina', 'pending')).toEqual(['Lina']);
		expect(names('jonas', 'done')).toEqual(['Paul']);
		expect(reportList(reports, 'jonas', 'pending').counts).toEqual({ pending: 1, done: 1 });
	});
});

test('likelyStudents finds the same name however it is written, the closest year first', () => {
	const students = [
		{ name: 'ole  Fischer ', year: 10 },
		{ name: 'Ole Fischer', year: 7 },
		{ name: 'Ole Fischerin', year: 7 }
	];
	const ole = { student: { name: 'Ole Fischer', year: 7 } };
	expect(likelyStudents(ole, students).map((s) => s.year)).toEqual([7, 10]);
	expect(likelyStudents({ student: { name: 'Ole', year: 7 } }, students)).toEqual([]);
});
