import { m } from '#lib/paraglide/messages.js';

/** School years the school allows (`min_year`/`max_year` of `GET /settings/public`). */
export interface YearRange {
	min: number;
	max: number;
}

/**
 * A tutor from outside the school (e.g. a former student): `year: null` in the API. The year select posts it as
 * this number, so the forms keep a plain number field.
 */
export const EXTERNAL = 0;

/** The years to pick from; a year outside the range that an item already has stays pickable (the API allows it). */
export function yearChoices({ min, max }: YearRange, current?: number | null): number[] {
	const years = Array.from({ length: max - min + 1 }, (_, i) => min + i);
	if (current && !years.includes(current)) years.push(current);
	return years.sort((a, b) => a - b);
}

/** The form's year as the API takes it. */
export const apiYear = (year: number | undefined) => (year === EXTERNAL ? null : year);

/** A tutor's year in lists and details; tutors without one are from outside the school. */
export const tutorYearLabel = (year: number | null | undefined) =>
	year ? m.year_option({ year }) : m.year_external_short();

/** The API refuses a year outside the range (422 with this text), e.g. after an admin shrank it. */
export const isYearRefused = (error: unknown) =>
	typeof (error as { detail?: unknown } | undefined)?.detail === 'string' &&
	(error as { detail: string }).detail.startsWith('the year has to be');
