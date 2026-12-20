import { m } from '#lib/paraglide/messages.js';
import { getLocale } from '#lib/paraglide/runtime.js';

/** Up to two initials for the avatar */
export function initials(name: string): string {
	const words = name.trim().split(/\s+/).filter(Boolean);
	const picked = words.length > 1 ? [words[0], words[words.length - 1]] : words;
	return picked.map((word) => word[0].toUpperCase()).join('');
}

/** "Maths and English" / "Mathe und Englisch" in the current language. */
export function formatList(items: string[], locale: string = getLocale()): string {
	return new Intl.ListFormat(locale, { type: 'conjunction' }).format(items);
}

/** Hours in the current language, e.g. 1.5 -> "1,5" in German. */
export function formatHours(hours: number, locale: string = getLocale()): string {
	return new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(hours);
}

/** "Maths 2 h, German 1 h" */
export function formatSubjectHours(subjects: { label: string; hours: number }[]): string {
	return subjects
		.map((s) => `${s.label} ${m.hours_short({ hours: formatHours(s.hours) })}`)
		.join(', ');
}

/** One block per hour, a half block for a remaining half hour (rounded to the nearest half). */
export function hourBlocks(hours: number): ('full' | 'half')[] {
	const halves = Math.max(0, Math.round(hours * 2));
	const blocks: ('full' | 'half')[] = Array.from({ length: Math.floor(halves / 2) }, () => 'full');
	if (halves % 2) blocks.push('half');
	return blocks;
}

export const TIME_ZONE = 'Europe/Berlin';

/** "09.12.2026, 08:15" / "12/09/2026, 08:15" in the current language. */
export function formatDateTime(iso: string, locale: string = getLocale()): string {
	return new Intl.DateTimeFormat(locale, {
		day: '2-digit',
		month: '2-digit',
		year: 'numeric',
		hour: '2-digit',
		minute: '2-digit',
		timeZone: TIME_ZONE
	}).format(new Date(iso));
}

/** "Emil" from "Emil Krüger". */
export function firstName(name: string): string {
	return name.trim().split(/\s+/)[0] ?? name;
}

/** "10 €" / "€10.50" in the current language. */
export function formatPrice(price: number, locale: string = getLocale()): string {
	return new Intl.NumberFormat(locale, {
		style: 'currency',
		currency: 'EUR',
		minimumFractionDigits: Number.isInteger(price) ? 0 : 2
	}).format(price);
}

/** "03.11.2026" / "11/03/2026" in the current language. */
export function formatDate(iso: string, locale: string = getLocale()): string {
	return new Intl.DateTimeFormat(locale, {
		day: '2-digit',
		month: '2-digit',
		year: 'numeric',
		timeZone: TIME_ZONE
	}).format(new Date(iso));
}
