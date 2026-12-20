import { error } from '@sveltejs/kit';
import type { Subject } from './client';

type Call = Promise<{ data?: unknown; response: Response }>;
type Loaded<T extends readonly Call[]> = { [K in keyof T]: NonNullable<Awaited<T[K]>['data']> };

/**
 * Runs the API calls of a page at once and hands back their data. If one fails the page ends with a 502 (the API
 * is down or broken). With `item`, that call loads the page's item: when it isn't there for this account (404, an
 * invalid id 422, or 403) the page is a 404 like any missing page.
 */
export async function loadAll<const T extends readonly Call[]>(
	what: string,
	calls: T,
	{ item }: { item?: number } = {}
): Promise<Loaded<T>> {
	const results = await Promise.all(calls);
	if (item !== undefined && [403, 404, 422].includes(results[item].response.status)) {
		error(404, `${what} not found`);
	}
	if (results.some((r) => r.data === undefined)) error(502, `API could not load the ${what}`);
	return results.map((r) => r.data) as Loaded<T>;
}

/** Subject names by id; old items may point to subjects that are gone ("?"). */
export function subjectLabel(subjects: Subject[]): (id: string) => string {
	const labels = new Map(subjects.map((s) => [s.id, s.label]));
	return (id) => labels.get(id) ?? '?';
}

/** The subjects a form offers: active ones only (inactive ones stay for old items), sorted by name. */
export function pickableSubjects(subjects: Subject[]) {
	return subjects
		.filter((s) => s.active)
		.map(({ id, label }) => ({ id, label }))
		.sort((a, b) => a.label.localeCompare(b.label));
}
