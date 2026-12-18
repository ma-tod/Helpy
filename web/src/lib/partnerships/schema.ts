import { z } from 'zod';
import { message } from '#lib/fields.js';
import { INFO_MAX } from '#lib/forms.js';

export const endPartnershipSchema = z.object({
	end_reason: z.string().trim().min(1, message('required')).max(INFO_MAX, message('too_long'))
});
