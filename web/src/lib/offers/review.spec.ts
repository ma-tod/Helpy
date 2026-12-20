import { describe, expect, test } from 'vitest';
import {
	acceptEffects,
	reviewList,
	stillFits,
	type ReviewOffer,
	type ReviewRequest,
	type ReviewTab
} from './review';

const labels: Record<string, string> = { m: 'Maths', e: 'English' };
const subjects = (hours: Record<string, number>) =>
	Object.entries(hours).map(([id, h]) => ({ id, label: labels[id], hours: h }));
const request = (id: string, student: string, hours: Record<string, number>, owner = 'Sabine') =>
	({ id, student, owner, subjects: subjects(hours) }) as ReviewRequest;
const offer = (
	name: string,
	requestId: string,
	hours: Record<string, number>,
	status: ReviewOffer['status'] = 'pending',
	day = '10'
) =>
	({
		id: name,
		requestId,
		member: { id: name, name },
		status,
		subjects: subjects(hours),
		createdAt: `2026-12-${day}T10:00:00Z`,
		respondedAt: status === 'declined' || status === 'accepted' ? `2026-12-${day}T12:00:00Z` : null
	}) as ReviewOffer;

describe('reviewList', () => {
	const requests = [
		request('r1', 'Emil', { m: 2, e: 1 }),
		request('r2', 'Ben', { m: 2 }, 'Petra Hoffmann')
	];
	const offers = [
		offer('Tom', 'r1', { m: 1 }, 'pending', '12'),
		offer('Aylin', 'r1', { e: 1 }, 'pending', '10'),
		offer('Jonas', 'r2', { m: 2 }, 'pending', '11'),
		offer('Mira', 'r1', { e: 1 }, 'forwarded'),
		offer('Finn', 'r1', { m: 1 }, 'declined', '08'),
		offer('Lukas', 'r2', { m: 1 }, 'withdrawn', '09'),
		offer('Gone', 'deleted', { m: 1 })
	];
	const view = (search: string, tab: ReviewTab) =>
		reviewList(offers, requests, search, tab).groups.map((g) => [
			g.request.student,
			g.offers.map((o) => o.member.name)
		]);

	test('groups by request, the longest waiting on top', () => {
		expect(view('', 'pending')).toEqual([
			['Emil', ['Aylin', 'Tom']],
			['Ben', ['Jonas']]
		]);
		expect(view('', 'forwarded')).toEqual([['Emil', ['Mira']]]);
	});

	test('decided ones: the latest decision on top', () => {
		expect(view('', 'decided')).toEqual([
			['Ben', ['Lukas']],
			['Emil', ['Finn']]
		]);
	});

	test('searches tutor, student and owner; the counts follow the search', () => {
		expect(view('hoffmann', 'pending')).toEqual([['Ben', ['Jonas']]]);
		expect(view('emil', 'pending')).toEqual([['Emil', ['Aylin', 'Tom']]]);
		expect(reviewList(offers, requests, 'sabine', 'pending').counts).toEqual({
			pending: 2,
			forwarded: 1,
			decided: 1
		});
		expect(view('tom', 'forwarded')).toEqual([]);
	});
});

describe('acceptEffects', () => {
	const open = request('r1', 'Emil', { m: 2, e: 1 });
	const jonas = offer('Jonas', 'r1', { m: 1 });

	test('takes the hours; others shrink, are declined or stay', () => {
		const others = [
			jonas,
			offer('Tom', 'r1', { m: 2, e: 1 }, 'forwarded'),
			offer('Aylin', 'r1', { e: 1 }),
			offer('Mira', 'r1', { m: 2 }, 'withdrawn'),
			offer('Ben', 'r2', { m: 2 })
		];
		const effects = acceptEffects(jonas, open, others);
		expect(effects.hours.map((s) => [s.label, s.before, s.after])).toEqual([
			['Maths', 2, 1],
			['English', 1, 1]
		]);
		expect(effects.closes).toBe(false);
		expect(effects.declined).toEqual([]);
		expect(effects.shrunk).toEqual([{ offer: others[1], subjects: subjects({ m: 1, e: 1 }) }]);
	});

	test('offers with nothing left are declined', () => {
		const all = offer('Jonas', 'r1', { m: 2 });
		const tom = offer('Tom', 'r1', { m: 1 });
		const mira = offer('Mira', 'r1', { m: 1, e: 1 });
		const effects = acceptEffects(all, open, [all, tom, mira]);
		expect(effects.declined).toEqual([tom]);
		expect(effects.shrunk).toEqual([{ offer: mira, subjects: subjects({ e: 1 }) }]);
	});

	test('closes the request once every hour is taken', () => {
		const all = offer('Jonas', 'r1', { m: 2, e: 1 });
		expect(acceptEffects(all, open, [all]).closes).toBe(true);
	});
});

test('an offer no longer fits when the request has fewer hours or lost the subject', () => {
	const jonas = offer('Jonas', 'r1', { m: 2 });
	expect(stillFits(jonas, request('r1', 'Emil', { m: 2 }))).toBe(true);
	expect(stillFits(jonas, request('r1', 'Emil', { m: 1 }))).toBe(false);
	expect(stillFits(jonas, request('r1', 'Emil', { e: 3 }))).toBe(false);
});
