import { z } from 'zod';
import { hoursList, message, parsePrice } from '#lib/fields.js';
import { INFO_MAX } from '#lib/forms.js';

/**
 * Making or editing an offer. One row per subject of the request: `row_ids` and `hours` have an entry for every
 * row, `subject_ids` only for the ticked ones (a checkbox isn't sent when unticked). Price as typed, like
 * at registration.
 */
export const offerSchema = z.object({
	row_ids: z.array(z.string()),
	subject_ids: z.array(z.string()).min(1, message('required')),
	hours: hoursList,
	price: z
		.string()
		.trim()
		.refine((value) => parsePrice(value) !== null, message('price_invalid')),
	additional_info: z.string().trim().max(INFO_MAX, message('too_long'))
});

export type OfferData = z.output<typeof offerSchema>;
