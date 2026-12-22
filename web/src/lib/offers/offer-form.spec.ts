import { describe, expect, test } from 'vitest';
import { offerRows, priceText, toOfferBody } from './offer-form';

const data = {
	row_ids: ['maths', 'german'],
	subject_ids: ['german'],
	hours: [2, 1],
	price: '10,50',
	additional_info: 'Mondays'
};

describe('offer form', () => {
	test('sends only the ticked subjects with their hours and the price', () => {
		expect(toOfferBody(data, { allowHours: true, allowPrice: true })).toEqual({
			subjects: [{ subject_id: 'german', hours: 1 }],
			price: 10.5,
			additional_info: 'Mondays'
		});
	});

	test('no hours and no price without the school allowing them', () => {
		expect(toOfferBody(data, { allowHours: false, allowPrice: false })).toEqual({
			subjects: [{ subject_id: 'german' }],
			price: undefined,
			additional_info: 'Mondays'
		});
	});

	test('an empty price is sent as none, so editing removes it', () => {
		expect(toOfferBody({ ...data, price: '' }, { allowHours: true, allowPrice: true }).price).toBe(
			null
		);
	});

	test('rows go up to the whole open hours, at least one', () => {
		const label = (id: string) => (id === 'maths' ? 'Maths' : '?');
		expect(
			offerRows(
				[
					{ subject_id: 'maths', hours: 2.5 },
					{ subject_id: 'x', hours: 0.5 }
				],
				label
			)
		).toEqual([
			{ id: 'maths', label: 'Maths', max: 2 },
			{ id: 'x', label: '?', max: 1 }
		]);
		expect(priceText(12.5)).toBe('12.5');
		expect(priceText(0)).toBe('');
	});
});
