import type { Gender } from '#lib/forms.js';
import { m } from '#lib/paraglide/messages.js';
import type { Request } from '#lib/server/api/client.js';

/** Who a request is for, as tutors see it: the name only with `anonymize_student_names` off. */
export interface RequestStudent {
	name: string | null;
	year: number;
	gender: Gender;
}

/** Null if the API sent nothing about the student (e.g. it was deleted). */
export function requestStudent(r: Request): RequestStudent | null {
	if (!r.student_year) return null;
	return { name: r.student_name || null, year: r.student_year, gender: r.student_gender };
}

const named = {
	male: m.request_for_male_named,
	female: m.request_for_female_named,
	diverse: m.request_for_diverse_named
};
const unnamed = {
	male: m.request_for_male,
	female: m.request_for_female,
	diverse: m.request_for_diverse
};

/** "For Emil (boy, year 7)", or "For a boy in year 7" without the name - like the tutors' mails. */
export const studentLine = ({ name, year, gender }: RequestStudent) =>
	name ? named[gender]({ name, year }) : unnamed[gender]({ year });
