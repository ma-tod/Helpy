import { describe, expect, test } from 'vitest';
import { partnershipList, type PartnershipRow, type PartnershipStatus } from './partnership-list';

const row = (student: string, owner: string, member: string, start: string, end?: string) =>
	({
		id: student,
		student,
		owner,
		member,
		status: end ? 'ended' : 'active',
		createdAt: `2026-${start}T10:00:00Z`,
		endedAt: end ? `2026-${end}T10:00:00Z` : null
	}) as PartnershipRow;

const rows = [
	row('Emil', 'Sabine Krüger', 'Jonas', '11-03'),
	row('Lina', 'Sabine Krüger', 'Aylin', '12-01'),
	row('Paul', 'Katrin Neumann', 'Jonas', '09-01', '12-10'),
	row('Ida', 'Katrin Neumann', 'Mira', '10-01', '11-10')
];
const names = (search: string, tab: PartnershipStatus) =>
	partnershipList(rows, search, tab).partnerships.map((p) => p.student);

describe('partnershipList', () => {
	test('the latest start or end is on top', () => {
		expect(names('', 'active')).toEqual(['Lina', 'Emil']);
		expect(names('', 'ended')).toEqual(['Paul', 'Ida']);
	});

	test('searches student, owner and tutor; the counts follow the search', () => {
		expect(names('emil', 'active')).toEqual(['Emil']);
		expect(names(' krüger', 'active')).toEqual(['Lina', 'Emil']);
		expect(names('jonas', 'ended')).toEqual(['Paul']);
		expect(partnershipList(rows, 'jonas', 'active').counts).toEqual({ active: 1, ended: 1 });
	});
});
