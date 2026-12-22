import { z } from 'zod';
import { message } from '#lib/fields.js';

/** The API's limit for each of the school's texts. */
export const LEGAL_TEXT_MAX = 10_000;

const text = z.string().max(LEGAL_TEXT_MAX, message('legal_too_long'));

export const legalSchema = z.object({
	imprint: text,
	privacy_school: text,
	terms_school: text
});
