import { beforeAll, describe, expect, it } from 'vitest';
import { partnershipTimeline, requestTimeline, type ApiEvent } from './events';
import { setLocale } from '#lib/paraglide/runtime.js';

beforeAll(() => setLocale('en', { reload: false }));

const labels: Record<string, string> = { m: 'Maths', e: 'English' };
const options = { subjectLabel: (id: string) => labels[id], me: 'me' };
const event = (type: string, at: string, data: ApiEvent['data'] = {}, actor_id?: string) => ({
	id: `${type}-${at}`,
	type,
	at,
	actor_id,
	data
});

describe('requestTimeline', () => {
	it('describes changes per subject and the info text, newest first', () => {
		const entries = requestTimeline(
			[
				event('request.created', '2026-12-08T15:42:00Z', {}, 'me'),
				event(
					'request.updated',
					'2026-12-09T07:15:00Z',
					{
						changes: {
							subjects: {
								before: [{ subject_id: 'm', hours: 1 }],
								after: [
									{ subject_id: 'm', hours: 2 },
									{ subject_id: 'e', hours: 1 }
								]
							}
						}
					},
					'me'
				),
				event('request.updated', '2026-12-08T16:03:00Z', {
					changes: { public_info: { before: '', after: 'Fractions' } }
				})
			],
			options
		);
		expect(entries.map((e) => [e.title, e.byYou])).toEqual([
			['Request changed', true],
			['Info text changed', false],
			['Request created', true]
		]);
		expect(entries[0].changes).toEqual([
			{ label: 'Maths', before: '1 h', after: '2 h' },
			{ label: 'English', before: 'not included', after: '1 h' }
		]);
		expect(entries[1].changes).toEqual([
			{ label: 'Info text', before: 'empty', after: 'Fractions' }
		]);
	});

	it('tells placed hours from own changes and skips unknown events', () => {
		const entries = requestTimeline(
			[
				event('request.updated', '2026-12-10T10:00:00Z', {
					changes: {
						subjects: {
							before: [{ subject_id: 'm', hours: 2 }],
							after: [{ subject_id: 'm', hours: 1 }]
						}
					},
					caused_by: { item_type: 'offer', item_id: 'o' }
				}),
				event('request.closed', '2026-12-11T10:00:00Z', {
					successful: true,
					caused_by: { item_type: 'offer', item_id: 'o' }
				}),
				event('request.seen_by_admin', '2026-12-09T10:00:00Z', {}, 'admin'),
				event('request.something_new', '2026-12-12T10:00:00Z'),
				// admin-only field, dropped by the API: nothing left to show
				event('request.updated', '2026-12-09T11:00:00Z', { changes: {} })
			],
			options
		);
		expect(entries.map((e) => [e.icon, e.title])).toEqual([
			['placed', 'All hours placed'],
			['placed', 'Some hours were placed'],
			['seen', 'Seen by your school']
		]);
	});
});

describe('requestTimeline for admins', () => {
	it('names who did it and shows publishing, hiding, notes and closing by hand', () => {
		const changed = (field: string, before: string, after: string) => ({
			changes: { [field]: { before, after } }
		});
		const published = changed('visibility_status', 'hidden', 'public');
		const hidden = changed('visibility_status', 'public', 'hidden');
		const entries = requestTimeline(
			[
				event('request.created', '2026-12-08T10:00:00Z', {}, 'p'),
				event('request.seen_by_admin', '2026-12-08T11:00:00Z', {}, 'me'),
				event('request.updated', '2026-12-08T12:00:00Z', published, 'me'),
				event('request.updated', '2026-12-08T13:00:00Z', hidden, 'gone'),
				event('request.updated', '2026-12-08T14:00:00Z', changed('admin_notes', '', 'Call'), 'a'),
				event('request.closed', '2026-12-08T15:00:00Z', { successful: true }, 'a')
			],
			{
				...options,
				names: new Map([
					['p', 'Sabine'],
					['a', 'Karin'],
					['me', 'Me']
				])
			}
		);
		expect(entries.map((e) => [e.title, e.byYou ? 'you' : e.by])).toEqual([
			['Closed, tutoring found', 'Karin'],
			['Admin notes changed', 'Karin'],
			['Hidden again', 'Deleted account'],
			['Published', 'you'],
			['Seen', 'you'],
			['Request created', 'Sabine']
		]);
		expect(entries[1].changes).toEqual([{ label: 'Admin notes', before: 'empty', after: 'Call' }]);
	});
});

describe('partnershipTimeline', () => {
	it('shows start, subject changes and the end with its reason', () => {
		const entries = partnershipTimeline(
			[
				event('partnership.created', '2026-11-03T16:25:00Z', { origin: 'offer' }, 'me'),
				event('partnership.subjects_changed', '2026-11-10T10:00:00Z', {
					changes: {
						subjects: {
							before: [{ subject_id: 'm', hours: 2 }],
							after: [{ subject_id: 'm', hours: 1 }]
						}
					}
				}),
				event('partnership.ended', '2026-12-01T10:00:00Z', { end_reason: 'Exams are over.' }, 'me')
			],
			options
		);
		expect(entries.map((e) => [e.icon, e.title, e.byYou])).toEqual([
			['ended', 'Partnership ended', true],
			['changed', 'Subjects changed', false],
			['partnership', 'Partnership started', true]
		]);
		expect(entries[0].note).toBe('Exams are over.');
		expect(entries[1].changes).toEqual([{ label: 'Maths', before: '2 h', after: '1 h' }]);
	});

	it('names who did it for admins', () => {
		const [ended, created] = partnershipTimeline(
			[
				event('partnership.created', '2026-11-03T16:25:00Z', {}, 'me'),
				event('partnership.ended', '2026-12-01T10:00:00Z', { end_reason: 'Over.' }, 'p')
			],
			{ ...options, names: new Map([['p', 'Sabine']]) }
		);
		expect(ended.by).toBe('Sabine');
		expect(created.byYou).toBe(true);
	});
});
