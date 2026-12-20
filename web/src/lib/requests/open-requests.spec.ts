import { describe, expect, it } from 'vitest';
import type { Offer, Request } from '#lib/server/api/client.js';
import { matchRequests, toOpenRequests } from './open-requests';

const request = (id: string, subjects: string[], more: Partial<Request> = {}) =>
	({
		id,
		subjects: subjects.map((subject_id) => ({ subject_id, hours: 1 })),
		public_info: '',
		created_at: `2026-12-${id}T10:00:00Z`,
		is_own: false,
		closed: false,
		...more
	}) as Request;
const offer = (request_id: string, status: Offer['status']) =>
	({ id: `offer-${request_id}`, request_id, status }) as Offer;
const label = (id: string) => id.toUpperCase();

describe('open requests', () => {
	it('leaves out own and closed ones, newest first', () => {
		const open = toOpenRequests(
			[
				request('10', ['m']),
				request('11', ['m'], { is_own: true }),
				request('12', ['m'], { closed: true }),
				request('13', ['d'])
			],
			[],
			label
		);
		expect(open.map((r) => r.id)).toEqual(['13', '10']);
		expect(open[0].subjects).toEqual([{ id: 'd', label: 'D', hours: 1 }]);
	});

	it('splits by the own subjects and skips requests with an active offer', () => {
		const open = toOpenRequests(
			[
				request('10', ['m', 'd']),
				request('11', ['d']),
				request('12', ['e']),
				request('13', ['m']),
				request('14', ['m'])
			],
			[offer('13', 'pending'), offer('14', 'withdrawn')],
			label
		);
		const { matching, others } = matchRequests(open, ['m']);
		expect(matching.map((r) => r.id)).toEqual(['14', '10']);
		expect(others).toBe(2);
		expect(matchRequests(open, [])).toEqual({ matching: [], others: 4 });
	});
});
