import { describe, expect, it } from 'vitest';
import { offerNotice, offerStatus } from './my-offer';

const maths = (hours: number) => [{ subject_id: 'm', hours }];
const event = (type: string, data: Record<string, unknown>, at = '2026-12-18T10:00:00Z') => ({
	id: type + at,
	type,
	at,
	data
});

describe('offerNotice', () => {
	it('tells how many hours someone else took', () => {
		const shrunk = event('offer.shrunk', {
			caused_by: { item_type: 'offer', item_id: 'x' },
			changes: { subjects: { before: maths(3), after: maths(2) } }
		});
		expect(offerNotice('pending', [shrunk])).toEqual({
			kind: 'shrunk',
			taken: 1,
			before: 3,
			after: 2
		});
	});

	it('uses the latest shrink and only while the offer is active', () => {
		const first = event(
			'offer.shrunk',
			{ changes: { subjects: { before: maths(3), after: maths(2) } } },
			'2026-12-18T10:00:00Z'
		);
		const second = event(
			'offer.shrunk',
			{ changes: { subjects: { before: maths(2), after: maths(1) } } },
			'2026-12-18T11:00:00Z'
		);
		expect(offerNotice('forwarded', [second, first])).toMatchObject({ before: 2, after: 1 });
		expect(offerNotice('withdrawn', [first])).toBeNull();
	});

	it('tells an automatic decline from one by the family', () => {
		expect(offerNotice('declined', [event('offer.declined', { caused_by: {} })])).toEqual({
			kind: 'declined_automatically'
		});
		const closed = event('offer.declined', { caused_by: { item_type: 'request', item_id: 'x' } });
		expect(offerNotice('declined', [closed])).toEqual({ kind: 'request_closed' });
		expect(offerNotice('declined', [event('offer.declined', {})])).toBeNull();
	});
});

it('calls a pending offer "waiting for the school"', () => {
	expect(offerStatus('pending')).toBe('waiting_for_school');
	expect(offerStatus('accepted')).toBe('accepted');
});
