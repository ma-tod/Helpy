import { HOURS_MAX, HOURS_MIN } from '#lib/forms.js';
import { parsePrice } from '#lib/fields.js';
import { type OfferData } from '#lib/offers/schema.js';

/** One row of the offer form: a subject of the request and how many hours of it are still open. */
export interface OfferRow {
	id: string;
	label: string;
	/** Whole hours the stepper goes up to. */
	max: number;
}

export function offerRows(
	subjects: { subject_id: string; hours: number }[],
	subjectLabel: (id: string) => string
): OfferRow[] {
	return subjects.map((s) => ({
		id: s.subject_id,
		label: subjectLabel(s.subject_id),
		max: Math.min(HOURS_MAX, Math.max(HOURS_MIN, Math.floor(s.hours)))
	}));
}

/**
 * The API payload's subjects and price. Without the school's permission neither hours nor a price is sent (a price
 * stays as it is).
 */
export function toOfferBody(
	data: OfferData,
	{ allowHours, allowPrice }: { allowHours: boolean; allowPrice: boolean }
) {
	const ticked = new Set(data.subject_ids);
	const subjects = data.row_ids
		.map((subject_id, i) => ({ subject_id, hours: data.hours[i] }))
		.filter((s) => ticked.has(s.subject_id))
		.map((s) => (allowHours ? s : { subject_id: s.subject_id }));
	const price = parsePrice(data.price);
	return {
		subjects,
		// Empty means no price at all, not 0; `null` also removes one when editing.
		price: allowPrice ? price || null : undefined,
		additional_info: data.additional_info
	};
}

/** The price field shows the profile price as a starting point ("" for none); "10,50" is accepted too. */
export const priceText = (price: number | null | undefined) => (price ? String(price) : '');
